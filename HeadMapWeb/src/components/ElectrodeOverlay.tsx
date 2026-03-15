import { useEffect, useRef } from 'react';
import { LANDMARKS, FACE_OVAL } from '../data/landmarks';
import { getElectrodes3D, REGION_COLORS } from '../data/electrodes3d';
import type { MontageName, ElectrodeOffsetMap } from '../data/electrodes3d';
import type { ProjectedElectrode, ViewMode } from '../utils/headPose';
import { estimateHeadModel, getPresetHeadModel, projectElectrode } from '../utils/headPose';
import { computeFrontalOffsets } from '../utils/landmarkOffsets';
import { mergeOffsets } from '../utils/mergeOffsets';
import { computeAnchoredPositions, FRONT_ANCHORED_IDS } from '../utils/landmarkAnchors';

interface Props {
  landmarks: { x: number; y: number; z: number }[] | null;
  transformMatrix: Float32Array | null;
  montage: MontageName;
  viewMode: ViewMode;
  width: number;
  height: number;
  isTracking: boolean;
  trackingLostAt: number | null;
  /** True when using front camera — X coordinates are flipped for mirror view */
  mirrored: boolean;
  /** Optional calibration overrides for head model estimation */
  calibration?: { radiusScale: number; skullCenterYOffset: number; electrodeOffsets?: Record<string, [number, number, number]> } | null;
}

/** EMA smoothing factor for offset temporal smoothing (0 = no update, 1 = instant) */
const OFFSET_SMOOTH_ALPHA = 0.3;

/** Minimum visibility threshold for live tracking.
 *  -0.5 allows electrodes on top/sides of head (near-perpendicular to camera)
 *  to remain visible even when hair hides the true skull extent. */
const VISIBILITY_THRESHOLD = -0.5;
/** Relaxed threshold when using cached pose — show more electrodes */
const CACHED_VISIBILITY_THRESHOLD = -0.8;

// MediaPipe eye contour landmark indices
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];

/**
 * Canvas overlay that draws EEG electrode positions on top of the camera feed.
 *
 * Supports both front (mirrored) and rear cameras.
 * Draws a privacy band over the patient's eyes (live tracking only).
 * Electrodes are placed using 3D spherical coordinates with head pose estimation.
 * Supports preset view modes (frontal, superior, left, right, posterior) that
 * don't require face tracking.
 * When tracking is lost in auto mode, persists electrodes from the last known
 * pose with a visual indicator and relaxed visibility threshold.
 */
export default function ElectrodeOverlay({
  landmarks,
  transformMatrix,
  montage,
  viewMode,
  width,
  height,
  isTracking,
  trackingLostAt,
  mirrored,
  calibration,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Smoothed offsets from previous frames (EMA) */
  const smoothedOffsetsRef = useRef<ElectrodeOffsetMap | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);

    const hasLandmarks = !!landmarks && landmarks.length >= 468;
    const isPreset = viewMode !== 'auto';

    // In auto mode, we need landmarks to draw anything
    if (!isPreset && !hasLandmarks) return;

    // X-coordinate helper: flip for front camera mirror in auto mode only
    const shouldMirror = !isPreset && mirrored;
    const mx = shouldMirror
      ? (normalizedX: number) => width - normalizedX * width
      : (normalizedX: number) => normalizedX * width;
    const mxPx = shouldMirror
      ? (px: number) => width - px
      : (px: number) => px;

    // Cached mode: tracking lost but we have last-known landmarks (auto mode only)
    const isCached = !isPreset && !isTracking && trackingLostAt !== null;
    const staleDurationMs = isCached ? performance.now() - trackingLostAt! : 0;

    // Dim electrodes gradually when using cached data (fade to 50% over 3s)
    const cacheDimFactor = isCached
      ? Math.max(0.5, 1.0 - (staleDurationMs / 3000) * 0.5)
      : 1.0;

    // Only draw face-dependent overlays when actively tracking in auto mode
    if (!isPreset && isTracking && hasLandmarks) {
      drawPrivacyBand(ctx, landmarks!, height, mx);
      drawFaceOval(ctx, landmarks!, height, mx);

      const nasion = landmarks![LANDMARKS.NASION];
      const foreheadTop = landmarks![LANDMARKS.FOREHEAD_TOP];
      const leftTemple = landmarks![LANDMARKS.LEFT_TEMPLE];
      const rightTemple = landmarks![LANDMARKS.RIGHT_TEMPLE];
      drawMeasurementLine(ctx, nasion, foreheadTop, height, mx, '#4ECDC4', 'Nasion-Vertex');
      drawMeasurementLine(ctx, leftTemple, rightTemple, height, mx, '#FFE66D', 'Coronal');
    }

    // Determine head model based on view mode
    let head;
    if (viewMode !== 'auto') {
      // Preset view: use cached head position from landmarks if available
      let cachedCenter: [number, number, number] | null = null;
      let cachedRadius: number | null = null;
      if (hasLandmarks) {
        const autoHead = estimateHeadModel(landmarks!, width, height, transformMatrix, calibration);
        cachedCenter = autoHead.center;
        cachedRadius = autoHead.radius;
      }
      head = getPresetHeadModel(viewMode, width, height, cachedCenter, cachedRadius);
    } else {
      // Auto mode: estimate from face landmarks + transformation matrix
      head = estimateHeadModel(landmarks!, width, height, transformMatrix, calibration);
    }

    // Relax visibility threshold when using cached pose
    const visThreshold = isCached ? CACHED_VISIBILITY_THRESHOLD : VISIBILITY_THRESHOLD;

    // ---- Per-electrode offset computation ----
    let finalOffsets: ElectrodeOffsetMap | null = null;
    try {
      // Layer 1: Algorithmic offsets from landmarks (auto mode only, when tracking)
      const algorithmicOffsets = (!isPreset && hasLandmarks && isTracking)
        ? computeFrontalOffsets(landmarks!, width, height)
        : null;

      // Layer 2: AI offsets from calibration
      const aiOffsets = calibration?.electrodeOffsets ?? null;

      // Merge both layers
      const rawMerged = mergeOffsets(algorithmicOffsets, aiOffsets);

      // Temporal smoothing (EMA) to reduce jitter from frame-to-frame landmark noise
      if (rawMerged) {
        const prev = smoothedOffsetsRef.current;
        if (prev) {
          const smoothed: ElectrodeOffsetMap = {};
          const allIds = new Set([...Object.keys(rawMerged), ...Object.keys(prev)]);
          for (const id of allIds) {
            const curr = rawMerged[id] ?? [0, 0, 0];
            const p = prev[id] ?? [0, 0, 0];
            smoothed[id] = [
              p[0] + OFFSET_SMOOTH_ALPHA * (curr[0] - p[0]),
              p[1] + OFFSET_SMOOTH_ALPHA * (curr[1] - p[1]),
              p[2] + OFFSET_SMOOTH_ALPHA * (curr[2] - p[2]),
            ];
          }
          smoothedOffsetsRef.current = smoothed;
        } else {
          smoothedOffsetsRef.current = rawMerged;
        }
      } else if (!isTracking) {
        // Keep smoothed offsets when cached, clear when no data at all
        if (!hasLandmarks) smoothedOffsetsRef.current = null;
      }

      finalOffsets = smoothedOffsetsRef.current;
    } catch {
      // If offset computation fails, proceed without offsets
      finalOffsets = null;
    }

    // Get 3D electrodes and project them
    const electrodes3d = getElectrodes3D(montage);

    // Compute anchored positions: face-mesh for frontal + 3D sphere for upper/posterior
    const anchors = (!isPreset && hasLandmarks && isTracking)
      ? computeAnchoredPositions(landmarks!, width, height, head)
      : null;

    const projected: ProjectedElectrode[] = electrodes3d
      .map((e) => {
        const p = projectElectrode(e, head, finalOffsets);
        // Override position with face mesh anchor when available
        if (anchors) {
          const anchor = anchors[e.id];
          if (anchor) {
            p.x = anchor.x;
            p.y = anchor.y;
            // Force high visibility only for front-facing anchored electrodes
            // (posterior electrodes keep their sphere-projected visibility so
            // they're naturally hidden from frontal view)
            if (FRONT_ANCHORED_IDS.has(e.id) && p.visibility < 0.3) {
              p.visibility = 0.3;
            }
          }
        }
        return p;
      })
      .filter((p) => p.visibility > visThreshold)
      .sort((a, b) => a.visibility - b.visibility); // draw far ones first

    // Draw electrodes with depth-based sizing
    for (const p of projected) {
      const color = REGION_COLORS[p.electrode.region];
      const visFactor = Math.max(0, Math.min(1, (p.visibility + 0.2) / 1.2));
      const dotRadius = 3 + visFactor * 4;
      const alpha = (0.3 + visFactor * 0.7) * cacheDimFactor;

      // Tattoo style for face-mesh-anchored electrodes; 3D style for sphere-projected
      if (anchors && FRONT_ANCHORED_IDS.has(p.electrode.id)) {
        drawElectrodeTattoo(ctx, mxPx(p.x), p.y, p.electrode.label, color, dotRadius, alpha);
      } else {
        drawElectrode3D(ctx, mxPx(p.x), p.y, p.electrode.label, color, dotRadius, alpha);
      }
    }

    // Draw "cached" indicator (auto mode only)
    if (isCached) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#FFE66D';
      ctx.font = 'bold 11px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeText('Electrode positions from last tracked pose', width / 2, height - 12);
      ctx.fillText('Electrode positions from last tracked pose', width / 2, height - 12);
      ctx.restore();
    }

    // Draw view mode label for preset views
    if (isPreset) {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#4ECDC4';
      ctx.font = 'bold 11px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      const viewLabel = viewMode.charAt(0).toUpperCase() + viewMode.slice(1) + ' view';
      ctx.strokeText(viewLabel, width / 2, height - 12);
      ctx.fillText(viewLabel, width / 2, height - 12);
      ctx.restore();
    }
  }, [landmarks, transformMatrix, montage, viewMode, width, height, isTracking, trackingLostAt, mirrored, calibration]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}

/**
 * Flat "tattoo" style for face-anchored electrodes.
 * Semi-transparent, no halo, thin outline — looks painted on the skin.
 */
function drawElectrodeTattoo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  color: string,
  radius: number,
  alpha: number,
) {
  // Semi-transparent filled circle (skin shows through)
  ctx.globalAlpha = alpha * 0.65;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  // Thin outline ring
  ctx.globalAlpha = alpha * 0.9;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Label — compact, close to the dot
  const fontSize = Math.round(7 + alpha * 2.5);
  ctx.font = `bold ${fontSize}px -apple-system, sans-serif`;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 2;
  ctx.textAlign = 'center';
  ctx.strokeText(label, x, y - radius - 2);
  ctx.fillText(label, x, y - radius - 2);

  ctx.globalAlpha = 1;
}

function drawElectrode3D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  color: string,
  radius: number,
  alpha: number,
) {
  ctx.globalAlpha = alpha * 0.3;
  ctx.beginPath();
  ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Label
  const fontSize = Math.round(7 + alpha * 3);
  ctx.font = `bold ${fontSize}px -apple-system, sans-serif`;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2.5;
  ctx.textAlign = 'center';
  ctx.strokeText(label, x, y - radius - 3);
  ctx.fillText(label, x, y - radius - 3);

  ctx.globalAlpha = 1;
}

/**
 * Draw a black band across the patient's eyes for privacy.
 * Uses eye contour landmarks to determine the band region.
 */
function drawPrivacyBand(
  ctx: CanvasRenderingContext2D,
  landmarks: { x: number; y: number; z: number }[],
  height: number,
  mx: (nx: number) => number,
) {
  const allEyeIndices = [...LEFT_EYE, ...RIGHT_EYE];
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;

  for (const idx of allEyeIndices) {
    const pt = landmarks[idx];
    const px = mx(pt.x);
    const py = pt.y * height;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  const eyeHeight = maxY - minY;
  const padX = eyeHeight * 0.8;
  const padY = eyeHeight * 1.2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(
    minX - padX,
    minY - padY,
    (maxX - minX) + padX * 2,
    (maxY - minY) + padY * 2,
  );
}

function drawFaceOval(
  ctx: CanvasRenderingContext2D,
  landmarks: { x: number; y: number; z: number }[],
  height: number,
  mx: (nx: number) => number,
) {
  ctx.beginPath();
  ctx.strokeStyle = '#4ECDC440';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < FACE_OVAL.length; i++) {
    const pt = landmarks[FACE_OVAL[i]];
    const x = mx(pt.x);
    const y = pt.y * height;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
}

function drawMeasurementLine(
  ctx: CanvasRenderingContext2D,
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  height: number,
  mx: (nx: number) => number,
  color: string,
  label: string,
) {
  const ax = mx(a.x);
  const ay = a.y * height;
  const bx = mx(b.x);
  const by = b.y * height;

  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const midX = (ax + bx) / 2;
  const midY = (ay + by) / 2;
  ctx.font = 'bold 10px -apple-system, sans-serif';
  ctx.fillStyle = color;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.textAlign = 'center';
  ctx.strokeText(label, midX, midY - 6);
  ctx.fillText(label, midX, midY - 6);
}

