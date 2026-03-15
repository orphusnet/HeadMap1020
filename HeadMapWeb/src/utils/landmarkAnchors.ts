/**
 * Face-mesh-anchored electrode positioning for ALL EEG electrodes.
 *
 * Three layers of positioning:
 *
 * 1. **Direct anchors** — Electrodes on the face mesh surface (Fp, AF, F7/F8,
 *    FT, T rows) are placed using weighted interpolation of MediaPipe landmarks.
 *    These produce a perfect "tattoo" effect.
 *
 * 2. **3D sphere-projected anchors** — Electrodes above the face mesh (FC, C rows)
 *    and behind the vertex (CP, P, PO, O rows) are positioned by projecting their
 *    standard ACNS spherical coordinates (theta, phi) through the 3D head model.
 *    This gives accurate skull-surface placement with correct 3D foreshortening.
 *
 * 3. **Boundary blend** — The F row (Fz, F3/F4) blends face-mesh extrapolation
 *    with 3D sphere projection for a seamless transition between the two methods.
 */

import type { HeadModel } from './headPose';
import { sphericalToCartesian } from '../data/electrodes3d';

type Landmark = { x: number; y: number; z: number };
type Point = { x: number; y: number };

const D = Math.PI / 180;

// ============================================================================
// Helpers
// ============================================================================

function toPixel(lm: Landmark, w: number, h: number): Point {
  return { x: lm.x * w, y: lm.y * h };
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function mid(...pts: Point[]): Point {
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  };
}

function wavg(pts: Array<{ pt: Point; w: number }>): Point {
  let x = 0, y = 0;
  for (const { pt, w } of pts) { x += pt.x * w; y += pt.y * w; }
  return { x, y };
}

/**
 * Project a point on the unit sphere (given by standard 10-20 spherical coords)
 * through the 3D head model to get a 2D pixel position.
 *
 * @param thetaDeg - Polar angle from vertex in degrees (0° = Cz, 90° = equator)
 * @param phiDeg   - Azimuthal angle in degrees (0° = nasion, 90° = right ear, 180° = inion)
 * @param head     - 3D head model with center, radius, and orientation axes
 */
function projectSpherical(thetaDeg: number, phiDeg: number, head: HeadModel): Point {
  const [lx, ly, lz] = sphericalToCartesian(thetaDeg * D, phiDeg * D);
  return {
    x: head.center[0] + head.radius * (head.right[0] * lx + head.up[0] * ly + head.forward[0] * lz),
    y: head.center[1] + head.radius * (head.right[1] * lx + head.up[1] * ly + head.forward[1] * lz),
  };
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Electrode IDs whose anchor positions are on the face mesh surface.
 * These get forced visibility ≥ 0.3 so they're always shown when face is tracked.
 * Also rendered with the flat "tattoo" style.
 */
export const FRONT_ANCHORED_IDS = new Set([
  'Fp1', 'Fp2', 'Fpz',
  'AF3', 'AF4', 'AF7', 'AF8', 'AFz',
  'F7', 'F8', 'FT7', 'FT8',
  'T7', 'T8', 'T3', 'T4',
  // F row — blended boundary between face mesh and sphere projection
  'F3', 'F4', 'F1', 'F2', 'F5', 'F6', 'Fz',
]);

/**
 * Compute face-anchored 2D pixel positions for ALL EEG electrodes.
 *
 * Returns a map of electrode ID → { x, y } in pixel coordinates.
 * Covers 10-20, 10-10, and PSG montage electrodes.
 *
 * Layer 1 (face mesh): Fp, AF, F7/F8, FT, T — direct landmark placement.
 * Layer 2 (sphere): FC, C, CP, P, PO, O — 3D sphere projection via HeadModel.
 * Boundary (F row): blends face mesh extrapolation with sphere projection.
 *
 * Returns null if landmarks are unavailable.
 */
export function computeAnchoredPositions(
  landmarks: Landmark[],
  width: number,
  height: number,
  head?: HeadModel | null,
): Record<string, Point> | null {
  if (!landmarks || landmarks.length < 468) return null;

  const px = (idx: number): Point => toPixel(landmarks[idx], width, height);
  const r: Record<string, Point> = {};

  // ==================================================================
  // Key reference points from face mesh
  // ==================================================================

  const nasion       = px(6);   // bridge of nose
  const foreheadTop  = px(10);  // top of forehead (midline)
  const glabella     = px(9);   // between eyebrows
  const upperMid     = px(151); // upper mid-forehead
  const leftTemple   = px(234);
  const rightTemple  = px(454);
  const lUpperFH     = px(67);  // left upper forehead
  const rUpperFH     = px(297); // right upper forehead
  const lHairline    = px(109); // left forehead near hairline
  const rHairline    = px(338); // right forehead near hairline
  const lLatFH       = px(103); // left lateral forehead
  const rLatFH       = px(332); // right lateral forehead
  const lTempleUp    = px(21);  // left upper temple
  const rTempleUp    = px(251); // right upper temple
  const lFaceTemple  = px(54);  // left face near temple
  const rFaceTemple  = px(284); // right face near temple
  const lEar         = px(127);
  const rEar         = px(356);

  // ==================================================================
  // 2D Extrapolation setup (fallback when head model unavailable)
  // ==================================================================

  const ddx = foreheadTop.x - nasion.x;
  const ddy = foreheadTop.y - nasion.y;
  const nfDist = Math.sqrt(ddx * ddx + ddy * ddy);
  if (nfDist < 1) return null;

  const mdx = ddx / nfDist;
  const mdy = ddy / nfDist;

  /** 2D fallback: extrapolate beyond foreheadTop along the midline direction. */
  const ext = (factor: number): Point => ({
    x: foreheadTop.x + mdx * nfDist * factor,
    y: foreheadTop.y + mdy * nfDist * factor,
  });

  // ==================================================================
  // Layer 1: Direct landmark anchors (on face mesh surface)
  // ==================================================================

  // -- Fp row (frontopolar) --
  r['Fp1'] = mid(lUpperFH, lHairline);
  r['Fp2'] = mid(rUpperFH, rHairline);
  r['Fpz'] = mid(r['Fp1'], r['Fp2']);

  // -- F7/F8 (anterior temporal) --
  r['F7'] = wavg([{ pt: lTempleUp, w: 0.5 }, { pt: lFaceTemple, w: 0.25 }, { pt: lLatFH, w: 0.25 }]);
  r['F8'] = wavg([{ pt: rTempleUp, w: 0.5 }, { pt: rFaceTemple, w: 0.25 }, { pt: rLatFH, w: 0.25 }]);

  // -- AF row --
  r['AFz'] = wavg([{ pt: foreheadTop, w: 0.6 }, { pt: upperMid, w: 0.2 }, { pt: glabella, w: 0.2 }]);
  r['AF3'] = lerp(r['Fp1'], r['AFz'], 0.45);
  r['AF4'] = lerp(r['Fp2'], r['AFz'], 0.45);
  r['AF7'] = lerp(r['Fp1'], r['F7'], 0.50);
  r['AF8'] = lerp(r['Fp2'], r['F8'], 0.50);

  // -- FT row (fronto-temporal) --
  r['FT7'] = wavg([{ pt: leftTemple, w: 0.4 }, { pt: lTempleUp, w: 0.35 }, { pt: lFaceTemple, w: 0.25 }]);
  r['FT8'] = wavg([{ pt: rightTemple, w: 0.4 }, { pt: rTempleUp, w: 0.35 }, { pt: rFaceTemple, w: 0.25 }]);

  // -- T row (temporal, at ear level) --
  r['T7'] = wavg([{ pt: leftTemple, w: 0.7 }, { pt: lEar, w: 0.3 }]);
  r['T8'] = wavg([{ pt: rightTemple, w: 0.7 }, { pt: rEar, w: 0.3 }]);
  r['T3'] = r['T7'];
  r['T4'] = r['T8'];

  // ==================================================================
  // Layer 2: F row boundary blend + 3D sphere-projected anchors
  // ==================================================================

  if (head) {
    // -- F row: blend face-mesh extrapolation (30%) with sphere projection (70%) --
    const fzMesh   = ext(0.30);
    const fzSphere = projectSpherical(45, 0, head);
    r['Fz'] = lerp(fzMesh, fzSphere, 0.7);

    // F3/F4 interpolate between blended Fz and face-mesh F7/F8
    r['F3'] = lerp(r['Fz'], r['F7'], 0.42);
    r['F4'] = lerp(r['Fz'], r['F8'], 0.42);
    r['F1'] = lerp(r['Fz'], r['F3'], 0.50);
    r['F2'] = lerp(r['Fz'], r['F4'], 0.50);
    r['F5'] = lerp(r['F3'], r['F7'], 0.50);
    r['F6'] = lerp(r['F4'], r['F8'], 0.50);

    // -- FC row (fronto-central): fully sphere-projected --
    r['FCz'] = projectSpherical(23, 0, head);
    r['FC1'] = projectSpherical(28, 330, head);
    r['FC2'] = projectSpherical(28, 30, head);
    r['FC3'] = projectSpherical(38, 306, head);
    r['FC4'] = projectSpherical(38, 54, head);
    r['FC5'] = projectSpherical(56, 290, head);
    r['FC6'] = projectSpherical(56, 70, head);

    // -- C row (central, at vertex): fully sphere-projected --
    r['Cz'] = projectSpherical(0, 0, head);
    r['C1'] = projectSpherical(23, 270, head);
    r['C2'] = projectSpherical(23, 90, head);
    r['C3'] = projectSpherical(46, 270, head);
    r['C4'] = projectSpherical(46, 90, head);
    r['C5'] = projectSpherical(68, 270, head);
    r['C6'] = projectSpherical(68, 90, head);

    // ==================================================================
    // Layer 3: Posterior anchors (fully sphere-projected)
    // ==================================================================

    // -- TP row (temporal-parietal) --
    r['TP7'] = projectSpherical(90, 252, head);
    r['TP8'] = projectSpherical(90, 108, head);

    // -- CP row (centro-parietal) --
    r['CPz'] = projectSpherical(23, 180, head);
    r['CP1'] = projectSpherical(28, 210, head);
    r['CP2'] = projectSpherical(28, 150, head);
    r['CP3'] = projectSpherical(38, 234, head);
    r['CP4'] = projectSpherical(38, 126, head);
    r['CP5'] = projectSpherical(56, 250, head);
    r['CP6'] = projectSpherical(56, 110, head);

    // -- P row (parietal) --
    r['Pz'] = projectSpherical(45, 180, head);
    r['P1'] = projectSpherical(50, 198, head);
    r['P2'] = projectSpherical(50, 162, head);
    r['P3'] = projectSpherical(58, 219, head);
    r['P4'] = projectSpherical(58, 141, head);
    r['P5'] = projectSpherical(68, 240, head);
    r['P6'] = projectSpherical(68, 120, head);
    r['P7'] = projectSpherical(90, 234, head);
    r['P8'] = projectSpherical(90, 126, head);
    r['T5'] = r['P7']; // 10-20 alias
    r['T6'] = r['P8'];

    // -- PO row (parieto-occipital) --
    r['POz'] = projectSpherical(68, 180, head);
    r['PO3'] = projectSpherical(72, 207, head);
    r['PO4'] = projectSpherical(72, 153, head);
    r['PO7'] = projectSpherical(82, 222, head);
    r['PO8'] = projectSpherical(82, 138, head);

    // -- O row (occipital) --
    r['Oz'] = projectSpherical(90, 180, head);
    r['O1'] = projectSpherical(90, 198, head);
    r['O2'] = projectSpherical(90, 162, head);

    // -- Iz (inion) --
    r['Iz'] = projectSpherical(113, 180, head);

  } else {
    // ==================================================================
    // Fallback: 2D extrapolation when head model is not available
    // ==================================================================

    // -- F row --
    r['Fz'] = ext(0.30);
    r['F3'] = lerp(r['Fz'], r['F7'], 0.42);
    r['F4'] = lerp(r['Fz'], r['F8'], 0.42);
    r['F1'] = lerp(r['Fz'], r['F3'], 0.50);
    r['F2'] = lerp(r['Fz'], r['F4'], 0.50);
    r['F5'] = lerp(r['F3'], r['F7'], 0.50);
    r['F6'] = lerp(r['F4'], r['F8'], 0.50);

    // -- FC row --
    r['FCz'] = ext(0.60);
    r['FC3'] = lerp(r['FCz'], r['FT7'], 0.42);
    r['FC4'] = lerp(r['FCz'], r['FT8'], 0.42);
    r['FC1'] = lerp(r['FCz'], r['FC3'], 0.50);
    r['FC2'] = lerp(r['FCz'], r['FC4'], 0.50);
    r['FC5'] = lerp(r['FC3'], r['FT7'], 0.50);
    r['FC6'] = lerp(r['FC4'], r['FT8'], 0.50);

    // -- C row --
    r['Cz'] = ext(1.0);
    r['C3'] = lerp(r['Cz'], r['T7'], 0.42);
    r['C4'] = lerp(r['Cz'], r['T8'], 0.42);
    r['C1'] = lerp(r['Cz'], r['C3'], 0.50);
    r['C2'] = lerp(r['Cz'], r['C4'], 0.50);
    r['C5'] = lerp(r['C3'], r['T7'], 0.50);
    r['C6'] = lerp(r['C4'], r['T8'], 0.50);

    // -- Posterior (2D fallback) --
    r['TP7'] = lerp(r['T7'], lEar, 0.30);
    r['TP8'] = lerp(r['T8'], rEar, 0.30);

    r['CPz'] = ext(1.15);
    r['CP3'] = lerp(r['CPz'], r['TP7'], 0.42);
    r['CP4'] = lerp(r['CPz'], r['TP8'], 0.42);
    r['CP1'] = lerp(r['CPz'], r['CP3'], 0.50);
    r['CP2'] = lerp(r['CPz'], r['CP4'], 0.50);
    r['CP5'] = lerp(r['CP3'], r['TP7'], 0.50);
    r['CP6'] = lerp(r['CP4'], r['TP8'], 0.50);

    r['P7'] = lerp(r['TP7'], lEar, 0.40);
    r['P8'] = lerp(r['TP8'], rEar, 0.40);
    r['T5'] = r['P7'];
    r['T6'] = r['P8'];

    r['Pz'] = ext(1.22);
    r['P3'] = lerp(r['Pz'], r['P7'], 0.42);
    r['P4'] = lerp(r['Pz'], r['P8'], 0.42);
    r['P1'] = lerp(r['Pz'], r['P3'], 0.50);
    r['P2'] = lerp(r['Pz'], r['P4'], 0.50);
    r['P5'] = lerp(r['P3'], r['P7'], 0.50);
    r['P6'] = lerp(r['P4'], r['P8'], 0.50);

    r['POz'] = ext(1.27);
    r['PO3'] = lerp(r['POz'], r['P7'], 0.42);
    r['PO4'] = lerp(r['POz'], r['P8'], 0.42);
    r['PO7'] = lerp(r['PO3'], r['P7'], 0.55);
    r['PO8'] = lerp(r['PO4'], r['P8'], 0.55);

    r['Oz'] = ext(1.30);
    r['O1'] = lerp(r['Oz'], r['P7'], 0.35);
    r['O2'] = lerp(r['Oz'], r['P8'], 0.35);

    r['Iz'] = ext(1.33);
  }

  // ==================================================================
  // PSG-specific electrodes (aliases / extras)
  // ==================================================================
  // EOG electrodes placed near eyes
  if (!r['E1']) r['E1'] = lerp(px(33), px(130), 0.5);  // near left eye outer-upper
  if (!r['E2']) r['E2'] = lerp(px(263), px(359), 0.5);  // near right eye outer-upper
  // M1/M2 (mastoid) — behind ears
  r['M1'] = head ? projectSpherical(100, 270, head) : lerp(lEar, leftTemple, -0.3);
  r['M2'] = head ? projectSpherical(100, 90, head)  : lerp(rEar, rightTemple, -0.3);
  // A1/A2 aliases for mastoid
  r['A1'] = r['M1'];
  r['A2'] = r['M2'];

  return r;
}
