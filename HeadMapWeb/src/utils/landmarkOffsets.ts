/**
 * Algorithmic per-electrode offsets computed from MediaPipe face landmarks.
 *
 * Uses real-time landmark positions to refine frontal electrode placement
 * based on individual facial geometry (asymmetry, brow ridge, temple width).
 *
 * Offsets are in head-local unit-sphere coordinates:
 *   +X = right (patient's right), +Y = up (toward vertex), +Z = forward (toward nasion)
 * Values are fractions of head radius (typically ±0.10).
 *
 * Only frontal electrodes are corrected (Fp1, Fp2, F3, F4, F7, F8, Fz)
 * since MediaPipe landmarks primarily cover the face.
 */

import { LANDMARKS } from '../data/landmarks';
import type { ElectrodeOffsetMap } from '../data/electrodes3d';

type Landmark = { x: number; y: number; z: number };

/** Maximum absolute offset per axis (clamp to avoid wild corrections) */
const MAX_OFFSET = 0.12;

/** Damping factor — reduce all corrections to avoid over-correction from landmark noise */
const DAMPING = 0.4;

/**
 * Compute per-electrode offsets for frontal electrodes based on facial landmarks.
 *
 * @param landmarks - MediaPipe 478-point face landmarks (normalized 0–1)
 * @param width - Canvas/video width in pixels
 * @param height - Canvas/video height in pixels
 * @returns ElectrodeOffsetMap for frontal electrodes, or null if landmarks are unreliable
 */
export function computeFrontalOffsets(
  landmarks: Landmark[],
  _width: number,
  _height: number,
): ElectrodeOffsetMap | null {
  if (!landmarks || landmarks.length < 468) return null;

  const nasion = landmarks[LANDMARKS.NASION];
  const glabella = landmarks[LANDMARKS.GLABELLA];
  const foreheadTop = landmarks[LANDMARKS.FOREHEAD_TOP];
  const leftTemple = landmarks[LANDMARKS.LEFT_TEMPLE];
  const rightTemple = landmarks[LANDMARKS.RIGHT_TEMPLE];
  const leftEyeOuter = landmarks[LANDMARKS.LEFT_EYE_OUTER];
  const rightEyeOuter = landmarks[LANDMARKS.RIGHT_EYE_OUTER];
  const chin = landmarks[LANDMARKS.CHIN];

  // Guard: check that key landmarks exist and are reasonable
  if (!nasion || !foreheadTop || !leftTemple || !rightTemple || !chin) return null;

  // -----------------------------------------------------------------------
  // Facial measurements (all in normalized coordinates)
  // -----------------------------------------------------------------------

  // Temple midpoint — the "center" of the face laterally
  const templeMidX = (leftTemple.x + rightTemple.x) / 2;
  const templeWidth = Math.abs(rightTemple.x - leftTemple.x);

  // Guard: if temple width is too small, landmarks are unreliable
  if (templeWidth < 0.05) return null;

  // Nasion lateral offset from face center — measures facial asymmetry
  const nasionLateralShift = (nasion.x - templeMidX) / templeWidth;

  // Eye lateral positions relative to temples
  const ipdNorm = Math.abs(rightEyeOuter.x - leftEyeOuter.x);
  // IPD ratio vs temple width — indicates how "set in" the eyes are
  // Average IPD/temple ratio ~0.55. Wider eyes push Fp1/Fp2 outward.
  const ipdToTempleRatio = ipdNorm / templeWidth;
  const ipdDeviation = ipdToTempleRatio - 0.55;

  // Forehead height ratio — nasion to forehead top vs total face height
  const faceHeight = Math.abs(chin.y - foreheadTop.y);
  if (faceHeight < 0.05) return null;
  const foreheadRatio = Math.abs(nasion.y - foreheadTop.y) / faceHeight;
  // Average forehead ratio ~0.25. Higher values = taller forehead
  const foreheadDeviation = foreheadRatio - 0.25;

  // Glabella depth — how prominent the brow ridge is
  // Glabella z should be more negative (closer to camera) than nasion z for prominent brow
  const browProminence = (nasion.z - glabella.z);

  // -----------------------------------------------------------------------
  // Compute offsets per electrode
  // -----------------------------------------------------------------------
  const offsets: ElectrodeOffsetMap = {};

  // Fz — midline frontal
  // Adjust Y (up/down) based on forehead height
  // Adjust X based on facial asymmetry (nasion shift)
  offsets['Fz'] = clampOffset([
    nasionLateralShift * DAMPING,
    foreheadDeviation * 0.5 * DAMPING,
    browProminence * 0.3 * DAMPING,
  ]);

  // Fp1 — left frontal pole (patient's left = -X in head-local coords)
  // Adjust lateral position based on IPD and asymmetry
  offsets['Fp1'] = clampOffset([
    (nasionLateralShift - ipdDeviation * 0.4) * DAMPING,
    foreheadDeviation * 0.3 * DAMPING,
    browProminence * 0.4 * DAMPING,
  ]);

  // Fp2 — right frontal pole (patient's right = +X)
  offsets['Fp2'] = clampOffset([
    (nasionLateralShift + ipdDeviation * 0.4) * DAMPING,
    foreheadDeviation * 0.3 * DAMPING,
    browProminence * 0.4 * DAMPING,
  ]);

  // F7 — left anterior temporal (near left temple)
  // Anchor to actual temple position — deviation from expected
  const leftTempleExpectedX = templeMidX - templeWidth * 0.5;
  const leftTempleActualX = leftTemple.x;
  const leftTempleShift = (leftTempleActualX - leftTempleExpectedX) / templeWidth;

  offsets['F7'] = clampOffset([
    (nasionLateralShift + leftTempleShift * 0.5) * DAMPING,
    foreheadDeviation * 0.2 * DAMPING,
    0,
  ]);

  // F8 — right anterior temporal (near right temple)
  const rightTempleExpectedX = templeMidX + templeWidth * 0.5;
  const rightTempleActualX = rightTemple.x;
  const rightTempleShift = (rightTempleActualX - rightTempleExpectedX) / templeWidth;

  offsets['F8'] = clampOffset([
    (nasionLateralShift + rightTempleShift * 0.5) * DAMPING,
    foreheadDeviation * 0.2 * DAMPING,
    0,
  ]);

  // F3 — left frontal (intermediate between Fz and F7)
  // Interpolate corrections from Fz and F7
  const f3x = (offsets['Fz'][0] + offsets['F7'][0]) * 0.5;
  const f3y = (offsets['Fz'][1] + offsets['F7'][1]) * 0.5;
  const f3z = (offsets['Fz'][2] + offsets['F7'][2]) * 0.5;
  offsets['F3'] = clampOffset([f3x, f3y, f3z]);

  // F4 — right frontal (intermediate between Fz and F8)
  const f4x = (offsets['Fz'][0] + offsets['F8'][0]) * 0.5;
  const f4y = (offsets['Fz'][1] + offsets['F8'][1]) * 0.5;
  const f4z = (offsets['Fz'][2] + offsets['F8'][2]) * 0.5;
  offsets['F4'] = clampOffset([f4x, f4y, f4z]);

  // Also provide corrections for AF-row electrodes (10-10 montage)
  // AF3/AF4 — interpolate between Fp and F corrections
  offsets['AF3'] = clampOffset([
    (offsets['Fp1'][0] + offsets['F3'][0]) * 0.5,
    (offsets['Fp1'][1] + offsets['F3'][1]) * 0.5,
    (offsets['Fp1'][2] + offsets['F3'][2]) * 0.5,
  ]);
  offsets['AF4'] = clampOffset([
    (offsets['Fp2'][0] + offsets['F4'][0]) * 0.5,
    (offsets['Fp2'][1] + offsets['F4'][1]) * 0.5,
    (offsets['Fp2'][2] + offsets['F4'][2]) * 0.5,
  ]);
  offsets['AF7'] = clampOffset([
    (offsets['Fp1'][0] + offsets['F7'][0]) * 0.5,
    (offsets['Fp1'][1] + offsets['F7'][1]) * 0.5,
    (offsets['Fp1'][2] + offsets['F7'][2]) * 0.5,
  ]);
  offsets['AF8'] = clampOffset([
    (offsets['Fp2'][0] + offsets['F8'][0]) * 0.5,
    (offsets['Fp2'][1] + offsets['F8'][1]) * 0.5,
    (offsets['Fp2'][2] + offsets['F8'][2]) * 0.5,
  ]);
  offsets['AFz'] = clampOffset([
    (offsets['Fp1'][0] + offsets['Fp2'][0] + offsets['Fz'][0]) / 3,
    (offsets['Fp1'][1] + offsets['Fp2'][1] + offsets['Fz'][1]) / 3,
    (offsets['Fp1'][2] + offsets['Fp2'][2] + offsets['Fz'][2]) / 3,
  ]);

  // Filter out near-zero offsets to keep the map clean
  const filtered: ElectrodeOffsetMap = {};
  for (const [id, offset] of Object.entries(offsets)) {
    const magnitude = Math.sqrt(offset[0] ** 2 + offset[1] ** 2 + offset[2] ** 2);
    if (magnitude > 0.002) {
      filtered[id] = offset;
    }
  }

  return Object.keys(filtered).length > 0 ? filtered : null;
}

/**
 * Clamp each component of an offset to ±MAX_OFFSET.
 */
function clampOffset(v: [number, number, number]): [number, number, number] {
  return [
    Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, v[0])),
    Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, v[1])),
    Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, v[2])),
  ];
}
