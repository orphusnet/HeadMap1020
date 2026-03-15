import { LANDMARKS } from '../data/landmarks';
import { sphericalToCartesian } from '../data/electrodes3d';
import type { Electrode3D, ElectrodeOffsetMap } from '../data/electrodes3d';

type Vec3 = [number, number, number];
type Landmark = { x: number; y: number; z: number };

export interface HeadModel {
  /** Head center in pixel coordinates */
  center: Vec3;
  /** Head radius in pixels */
  radius: number;
  /** Screen-space vector for head's local X axis (right/left) */
  right: Vec3;
  /** Screen-space vector for head's local Y axis (vertex/chin) */
  up: Vec3;
  /** Screen-space vector for head's local Z axis (nasion/inion) */
  forward: Vec3;
}

export interface ProjectedElectrode {
  x: number;
  y: number;
  /** How much the electrode faces the camera (1 = fully facing, 0 = edge, <0 = behind) */
  visibility: number;
  electrode: Electrode3D;
}

// ============================================================================
// Preset view modes
// ============================================================================

export type ViewMode =
  | 'auto'       // Live face tracking
  | 'frontal'    // Camera in front of face
  | 'superior'   // Camera above, looking down (nasion at top of screen)
  | 'left'       // Camera on patient's left side
  | 'right'      // Camera on patient's right side
  | 'posterior';  // Camera behind head (inion facing camera)

/**
 * Orientation presets for each view mode.
 *
 * Each preset defines how the three head axes map to screen space:
 *   right   = screen direction for head's +X axis (patient's right)
 *   up      = screen direction for head's +Y axis (toward vertex)
 *   forward = screen direction for head's +Z axis (toward nasion)
 *
 * Screen space: +X = right, +Y = down, +Z = toward viewer.
 * Camera always looks along -Z, so electrodes with positive Z component
 * in their world normal face the camera (visibility > 0).
 */
const VIEW_PRESETS: Record<Exclude<ViewMode, 'auto'>, { right: Vec3; up: Vec3; forward: Vec3 }> = {
  // Frontal: looking at the patient's face (medical convention)
  // Patient's right → viewer's left → screen LEFT
  frontal: {
    right:   [-1, 0,  0],  // head right → screen left (facing the patient)
    up:      [0, -1,  0],  // head vertex → screen up (Y inverted)
    forward: [0,  0,  1],  // head nasion → toward camera
  },
  // Superior: vertex faces camera, nasion points up on screen
  superior: {
    right:   [1,  0,  0],  // head right → screen right
    up:      [0,  0,  1],  // head vertex → toward camera
    forward: [0, -1,  0],  // head nasion → screen up (Y inverted)
  },
  // Left lateral: camera on patient's LEFT, patient's right ear faces camera
  // Patient's left side is toward camera from the left
  left: {
    right:   [0,  0, -1],  // head right → away from camera (right ear is far side)
    up:      [0, -1,  0],  // head vertex → screen up
    forward: [-1, 0,  0],  // head nasion → screen left
  },
  // Right lateral: camera on patient's RIGHT, patient's left ear faces camera
  right: {
    right:   [0,  0,  1],  // head right → toward camera (right ear faces camera)
    up:      [0, -1,  0],  // head vertex → screen up
    forward: [1,  0,  0],  // head nasion → screen right
  },
  // Posterior: camera behind head, inion faces camera
  // Standing behind patient: their right is on viewer's right
  posterior: {
    right:   [1,  0,  0],  // head right → screen right (behind the patient)
    up:      [0, -1,  0],  // head vertex → screen up
    forward: [0,  0, -1],  // head nasion → away from camera
  },
};

// --- Vector math helpers ---

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (len < 1e-8) return [0, 0, 1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function vecLen(v: Vec3): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

/**
 * Convert a MediaPipe landmark (normalized 0-1) to pixel coordinates.
 * MediaPipe z is roughly in the same scale as x (normalized by image width).
 */
function lmToPixel(lm: Landmark, w: number, h: number): Vec3 {
  return [lm.x * w, lm.y * h, lm.z * w];
}

// ============================================================================
// Head model estimation
// ============================================================================

/**
 * Estimate the 3D head model from MediaPipe landmarks + optional transformation matrix.
 *
 * When a transformation matrix is provided (from FaceLandmarker Tasks API),
 * the rotation (right/up/forward vectors) is extracted directly from the matrix
 * for much more accurate head pose on lateral/profile views.
 *
 * Head center and radius are still derived from landmarks for screen-space accuracy.
 */
export function estimateHeadModel(
  landmarks: Landmark[],
  width: number,
  height: number,
  transformMatrix?: Float32Array | null,
  calibration?: { radiusScale: number; skullCenterYOffset: number } | null,
): HeadModel {
  const leftTemple = lmToPixel(landmarks[LANDMARKS.LEFT_TEMPLE], width, height);
  const rightTemple = lmToPixel(landmarks[LANDMARKS.RIGHT_TEMPLE], width, height);
  const foreheadTop = lmToPixel(landmarks[LANDMARKS.FOREHEAD_TOP], width, height);
  const chin = lmToPixel(landmarks[LANDMARKS.CHIN], width, height);
  const nasion = lmToPixel(landmarks[LANDMARKS.NASION], width, height);

  // Head radius: temple-to-temple approximates skull diameter, so radius ≈ half.
  // Default 0.65 accounts for the full skull extending well beyond the visible face
  // mesh boundary (hair hides the true forehead extent and skull curvature).
  const earDist = vecLen(sub(rightTemple, leftTemple));
  const radius = earDist * (calibration?.radiusScale ?? 0.65);

  // Head center: the nasion-forehead midpoint is too low when hair covers the forehead.
  // Shift the center significantly upward (default 0.20 of face height above the
  // nasion-forehead midpoint) so the sphere represents the full skull, not just
  // the visible face. This ensures Cz projects to the true vertex.
  const faceHeight = Math.abs(chin[1] - foreheadTop[1]);
  const baseCenterY = (nasion[1] + foreheadTop[1]) / 2;
  const skullCenterY = baseCenterY - faceHeight * (calibration?.skullCenterYOffset ?? 0.20);
  const center: Vec3 = [
    (leftTemple[0] + rightTemple[0]) / 2,
    skullCenterY,
    (leftTemple[2] + rightTemple[2]) / 2,
  ];

  let right: Vec3;
  let up: Vec3;
  let forward: Vec3;

  if (transformMatrix && transformMatrix.length >= 16) {
    const m = transformMatrix;

    // Extract rotation columns and normalize
    right   = normalize([m[0], m[1], m[2]]);
    up      = normalize([m[4], m[5], m[6]]);
    forward = normalize([m[8], m[9], m[10]]);

    // Convert from MediaPipe face coordinate system to screen space
    right = [right[0], -right[1], right[2]];
    up = [-up[0], up[1], -up[2]];
    forward = [forward[0], -forward[1], forward[2]];

    // Ensure orthogonality by re-deriving
    forward = normalize(forward);
    right = normalize(cross(up, forward));
    up = normalize(cross(forward, right));

    // Validate axes against landmark ground truth.
    // The transformation matrix convention may differ across cameras (front vs rear)
    // and platforms. Landmark positions in image coordinates are the ground truth.
    //
    // IMPORTANT: When negating an axis, do NOT recompute the other axes via cross
    // products — that would cascade the negation (e.g., negating right then
    // recomputing up = cross(forward, right) would also negate up, pushing
    // electrodes below the face). Each axis is used independently in projection,
    // so slight non-orthogonality is acceptable.

    // Right axis: should point from left temple to right temple
    const landmarkRightDir = normalize(sub(rightTemple, leftTemple));
    if (dot(right, landmarkRightDir) < 0) {
      right = scale(right, -1) as Vec3;
    }

    // Up axis: should point from chin toward forehead (upward on screen = -Y)
    const landmarkUpDir = normalize(sub(foreheadTop, chin));
    if (dot(up, landmarkUpDir) < 0) {
      up = scale(up, -1) as Vec3;
    }

    // Forward axis: should point toward camera (positive Z in screen space).
    // The nose tip should be "in front of" the temple midpoint relative to forward.
    const noseTip = lmToPixel(landmarks[LANDMARKS.NOSE_TIP], width, height);
    const templeMid = scale(add(leftTemple, rightTemple), 0.5);
    const noseDir = sub(noseTip, templeMid);
    if (dot(forward, noseDir) < 0) {
      forward = scale(forward, -1) as Vec3;
    }
  } else {
    // Fallback: Manual pose estimation from landmarks
    const noseTip = lmToPixel(landmarks[LANDMARKS.NOSE_TIP], width, height);

    const rawRight = normalize(sub(rightTemple, leftTemple));
    const rawUp = normalize(sub(foreheadTop, chin));

    forward = normalize(cross(rawRight, rawUp));

    const noseToTemple = sub(noseTip, scale(add(leftTemple, rightTemple), 0.5));
    if (dot(noseToTemple, forward) > 0) {
      forward = scale(forward, -1);
    }

    up = normalize(cross(forward, rawRight));
    right = normalize(cross(up, forward));
  }

  return { center, radius, right, up, forward };
}

/**
 * Create a HeadModel for a preset view mode (no face tracking needed).
 *
 * Uses either the provided center/radius (from cached landmarks) or
 * sensible defaults for screen-center placement.
 */
export function getPresetHeadModel(
  view: Exclude<ViewMode, 'auto'>,
  width: number,
  height: number,
  cachedCenter?: Vec3 | null,
  cachedRadius?: number | null,
): HeadModel {
  const preset = VIEW_PRESETS[view];
  const center = cachedCenter ?? [width / 2, height * 0.4, 0];
  const radius = cachedRadius ?? Math.min(width, height) * 0.3;

  return {
    center,
    radius,
    right: preset.right,
    up: preset.up,
    forward: preset.forward,
  };
}

// ============================================================================
// Electrode projection
// ============================================================================

/** Camera always looks along +Z in screen space */
const CAMERA_DIR: Vec3 = [0, 0, 1];

/**
 * Project a 3D electrode position onto the 2D screen.
 *
 * Takes the electrode's spherical coordinates, transforms them using the
 * head model, and returns screen coordinates + visibility.
 *
 * Visibility is computed against the fixed camera direction [0, 0, 1],
 * which correctly handles all view orientations (not just frontal).
 */
export function projectElectrode(
  electrode: Electrode3D,
  head: HeadModel,
  offsets?: ElectrodeOffsetMap | null,
): ProjectedElectrode {
  // Convert spherical to unit-sphere Cartesian
  // In our coord system: +X=right, +Y=up(vertex), +Z=forward(nasion)
  let [lx, ly, lz] = sphericalToCartesian(electrode.theta, electrode.phi);

  // Apply per-electrode offset if available
  if (offsets) {
    const offset = offsets[electrode.id];
    if (offset) {
      lx += offset[0];
      ly += offset[1];
      lz += offset[2];
      // Re-normalize to stay on sphere surface
      const len = Math.sqrt(lx * lx + ly * ly + lz * lz);
      if (len > 1e-8) {
        lx /= len;
        ly /= len;
        lz /= len;
      }
    }
  }

  // Transform from head-local to world/screen coordinates
  const worldPos: Vec3 = add(
    head.center,
    add(
      add(
        scale(head.right, head.radius * lx),
        scale(head.up, head.radius * ly),
      ),
      scale(head.forward, head.radius * lz),
    ),
  );

  // Visibility: how much the electrode's surface normal faces the camera.
  // Camera direction in screen space is always [0, 0, 1] (toward viewer).
  const worldNormal: Vec3 = normalize(
    add(
      add(
        scale(head.right, lx),
        scale(head.up, ly),
      ),
      scale(head.forward, lz),
    ),
  );

  const visibility = dot(worldNormal, CAMERA_DIR);

  return {
    x: worldPos[0],
    y: worldPos[1],
    visibility,
    electrode,
  };
}
