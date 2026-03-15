/**
 * ACNS-standard EEG electrode positions in spherical coordinates.
 * Ported from HeadMapWeb — identical coordinate data.
 *
 * Coordinate system:
 *   theta = polar angle from vertex (Cz). 0° = vertex, 90° = equator at ears.
 *   phi   = azimuthal angle. 0° = front (nasion), 90° = right ear,
 *           180° = back (inion), 270° = left ear.
 */

export type ElectrodeRegion =
  | 'frontal'
  | 'central'
  | 'temporal'
  | 'parietal'
  | 'occipital'
  | 'reference'
  | 'ground';

export type MontageName = '10-20' | '10-10' | 'PSG';

export interface Electrode3D {
  id: string;
  label: string;
  /** Polar angle from vertex in radians (0 = Cz/top, PI/2 = equator at ears) */
  theta: number;
  /** Azimuthal angle in radians (0 = front/nasion, PI/2 = right, PI = back/inion, 3PI/2 = left) */
  phi: number;
  region: ElectrodeRegion;
}

export const REGION_COLORS: Record<ElectrodeRegion, number> = {
  frontal:   0xFF6B6B,
  central:   0x4ECDC4,
  temporal:  0xFFE66D,
  parietal:  0xA8E6CF,
  occipital: 0x95B8D1,
  reference: 0xDDA0DD,
  ground:    0xFF8C42,
};

export const REGION_COLORS_CSS: Record<ElectrodeRegion, string> = {
  frontal:   '#FF6B6B',
  central:   '#4ECDC4',
  temporal:  '#FFE66D',
  parietal:  '#A8E6CF',
  occipital: '#95B8D1',
  reference: '#DDA0DD',
  ground:    '#FF8C42',
};

const D = Math.PI / 180;

const E1020_3D: Electrode3D[] = [
  { id: 'Fz',  label: 'Fz',  theta: 45*D,  phi: 0,       region: 'frontal' },
  { id: 'Cz',  label: 'Cz',  theta: 0,     phi: 0,       region: 'central' },
  { id: 'Pz',  label: 'Pz',  theta: 45*D,  phi: 180*D,   region: 'parietal' },
  { id: 'Fp1', label: 'Fp1', theta: 90*D,  phi: 342*D,   region: 'frontal' },
  { id: 'Fp2', label: 'Fp2', theta: 90*D,  phi: 18*D,    region: 'frontal' },
  { id: 'F7',  label: 'F7',  theta: 90*D,  phi: 306*D,   region: 'frontal' },
  { id: 'F8',  label: 'F8',  theta: 90*D,  phi: 54*D,    region: 'frontal' },
  { id: 'T3',  label: 'T3',  theta: 90*D,  phi: 270*D,   region: 'temporal' },
  { id: 'T4',  label: 'T4',  theta: 90*D,  phi: 90*D,    region: 'temporal' },
  { id: 'T5',  label: 'T5',  theta: 90*D,  phi: 234*D,   region: 'temporal' },
  { id: 'T6',  label: 'T6',  theta: 90*D,  phi: 126*D,   region: 'temporal' },
  { id: 'O1',  label: 'O1',  theta: 90*D,  phi: 198*D,   region: 'occipital' },
  { id: 'O2',  label: 'O2',  theta: 90*D,  phi: 162*D,   region: 'occipital' },
  { id: 'F3',  label: 'F3',  theta: 58*D,  phi: 321*D,   region: 'frontal' },
  { id: 'F4',  label: 'F4',  theta: 58*D,  phi: 39*D,    region: 'frontal' },
  { id: 'C3',  label: 'C3',  theta: 46*D,  phi: 270*D,   region: 'central' },
  { id: 'C4',  label: 'C4',  theta: 46*D,  phi: 90*D,    region: 'central' },
  { id: 'P3',  label: 'P3',  theta: 58*D,  phi: 219*D,   region: 'parietal' },
  { id: 'P4',  label: 'P4',  theta: 58*D,  phi: 141*D,   region: 'parietal' },
  { id: 'A1',  label: 'A1',  theta: 100*D, phi: 270*D,   region: 'reference' },
  { id: 'A2',  label: 'A2',  theta: 100*D, phi: 90*D,    region: 'reference' },
];

const E1010_EXTRA_3D: Electrode3D[] = [
  { id: 'AFz', label: 'AFz', theta: 68*D,  phi: 0,       region: 'frontal' },
  { id: 'AF3', label: 'AF3', theta: 72*D,  phi: 333*D,   region: 'frontal' },
  { id: 'AF4', label: 'AF4', theta: 72*D,  phi: 27*D,    region: 'frontal' },
  { id: 'AF7', label: 'AF7', theta: 82*D,  phi: 318*D,   region: 'frontal' },
  { id: 'AF8', label: 'AF8', theta: 82*D,  phi: 42*D,    region: 'frontal' },
  { id: 'F1',  label: 'F1',  theta: 50*D,  phi: 342*D,   region: 'frontal' },
  { id: 'F2',  label: 'F2',  theta: 50*D,  phi: 18*D,    region: 'frontal' },
  { id: 'F5',  label: 'F5',  theta: 68*D,  phi: 312*D,   region: 'frontal' },
  { id: 'F6',  label: 'F6',  theta: 68*D,  phi: 48*D,    region: 'frontal' },
  { id: 'FCz', label: 'FCz', theta: 23*D,  phi: 0,       region: 'central' },
  { id: 'FC1', label: 'FC1', theta: 28*D,  phi: 330*D,   region: 'central' },
  { id: 'FC2', label: 'FC2', theta: 28*D,  phi: 30*D,    region: 'central' },
  { id: 'FC3', label: 'FC3', theta: 38*D,  phi: 306*D,   region: 'central' },
  { id: 'FC4', label: 'FC4', theta: 38*D,  phi: 54*D,    region: 'central' },
  { id: 'FC5', label: 'FC5', theta: 56*D,  phi: 290*D,   region: 'central' },
  { id: 'FC6', label: 'FC6', theta: 56*D,  phi: 70*D,    region: 'central' },
  { id: 'FT7', label: 'FT7', theta: 90*D,  phi: 288*D,   region: 'temporal' },
  { id: 'FT8', label: 'FT8', theta: 90*D,  phi: 72*D,    region: 'temporal' },
  { id: 'C1',  label: 'C1',  theta: 23*D,  phi: 270*D,   region: 'central' },
  { id: 'C2',  label: 'C2',  theta: 23*D,  phi: 90*D,    region: 'central' },
  { id: 'C5',  label: 'C5',  theta: 68*D,  phi: 270*D,   region: 'central' },
  { id: 'C6',  label: 'C6',  theta: 68*D,  phi: 90*D,    region: 'central' },
  { id: 'CPz', label: 'CPz', theta: 23*D,  phi: 180*D,   region: 'parietal' },
  { id: 'CP1', label: 'CP1', theta: 28*D,  phi: 210*D,   region: 'parietal' },
  { id: 'CP2', label: 'CP2', theta: 28*D,  phi: 150*D,   region: 'parietal' },
  { id: 'CP3', label: 'CP3', theta: 38*D,  phi: 234*D,   region: 'parietal' },
  { id: 'CP4', label: 'CP4', theta: 38*D,  phi: 126*D,   region: 'parietal' },
  { id: 'CP5', label: 'CP5', theta: 56*D,  phi: 250*D,   region: 'parietal' },
  { id: 'CP6', label: 'CP6', theta: 56*D,  phi: 110*D,   region: 'parietal' },
  { id: 'TP7', label: 'TP7', theta: 90*D,  phi: 252*D,   region: 'temporal' },
  { id: 'TP8', label: 'TP8', theta: 90*D,  phi: 108*D,   region: 'temporal' },
  { id: 'P1',  label: 'P1',  theta: 50*D,  phi: 198*D,   region: 'parietal' },
  { id: 'P2',  label: 'P2',  theta: 50*D,  phi: 162*D,   region: 'parietal' },
  { id: 'P5',  label: 'P5',  theta: 68*D,  phi: 240*D,   region: 'parietal' },
  { id: 'P6',  label: 'P6',  theta: 68*D,  phi: 120*D,   region: 'parietal' },
  { id: 'P7',  label: 'P7',  theta: 90*D,  phi: 234*D,   region: 'temporal' },
  { id: 'P8',  label: 'P8',  theta: 90*D,  phi: 126*D,   region: 'temporal' },
  { id: 'POz', label: 'POz', theta: 68*D,  phi: 180*D,   region: 'occipital' },
  { id: 'PO3', label: 'PO3', theta: 72*D,  phi: 207*D,   region: 'occipital' },
  { id: 'PO4', label: 'PO4', theta: 72*D,  phi: 153*D,   region: 'occipital' },
  { id: 'PO7', label: 'PO7', theta: 82*D,  phi: 222*D,   region: 'occipital' },
  { id: 'PO8', label: 'PO8', theta: 82*D,  phi: 138*D,   region: 'occipital' },
  { id: 'Oz',  label: 'Oz',  theta: 90*D,  phi: 180*D,   region: 'occipital' },
  { id: 'Iz',  label: 'Iz',  theta: 113*D, phi: 180*D,   region: 'occipital' },
  { id: 'Nz',  label: 'Nz',  theta: 113*D, phi: 0,       region: 'reference' },
];

const E_PSG_3D: Electrode3D[] = [
  { id: 'F3',   label: 'F3',         theta: 58*D,  phi: 321*D,  region: 'frontal' },
  { id: 'F4',   label: 'F4',         theta: 58*D,  phi: 39*D,   region: 'frontal' },
  { id: 'C3',   label: 'C3',         theta: 46*D,  phi: 270*D,  region: 'central' },
  { id: 'C4',   label: 'C4',         theta: 46*D,  phi: 90*D,   region: 'central' },
  { id: 'O1',   label: 'O1',         theta: 90*D,  phi: 198*D,  region: 'occipital' },
  { id: 'O2',   label: 'O2',         theta: 90*D,  phi: 162*D,  region: 'occipital' },
  { id: 'M1',   label: 'M1',         theta: 100*D, phi: 270*D,  region: 'reference' },
  { id: 'M2',   label: 'M2',         theta: 100*D, phi: 90*D,   region: 'reference' },
  { id: 'E1',   label: 'E1 (LOC)',   theta: 95*D,  phi: 335*D,  region: 'reference' },
  { id: 'E2',   label: 'E2 (ROC)',   theta: 95*D,  phi: 25*D,   region: 'reference' },
  { id: 'EMG1', label: 'Chin EMG1',  theta: 110*D, phi: 350*D,  region: 'ground' },
  { id: 'EMG2', label: 'Chin EMG2',  theta: 110*D, phi: 10*D,   region: 'ground' },
  { id: 'Fpz',  label: 'Fpz (Gnd)',  theta: 90*D,  phi: 0,      region: 'ground' },
];

export function getElectrodes3D(montage: MontageName): Electrode3D[] {
  switch (montage) {
    case '10-20': return E1020_3D;
    case '10-10': return [...E1020_3D, ...E1010_EXTRA_3D];
    case 'PSG':   return E_PSG_3D;
  }
}

/**
 * Convert spherical (theta, phi) to unit-sphere Cartesian.
 * +X = right, +Y = up (toward vertex), +Z = forward (toward nasion/camera)
 */
export function sphericalToCartesian(theta: number, phi: number): [number, number, number] {
  const x = Math.sin(theta) * Math.sin(phi);
  const y = Math.cos(theta);
  const z = Math.sin(theta) * Math.cos(phi);
  return [x, y, z];
}
