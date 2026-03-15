export type ElectrodeRegion =
  | 'frontal'
  | 'central'
  | 'temporal'
  | 'parietal'
  | 'occipital'
  | 'reference'
  | 'ground';

export interface Electrode {
  id: string;
  label: string;
  /** Anteroposterior 0 = nasion, 1 = inion */
  ap: number;
  /** Lateral 0 = left, 0.5 = midline, 1 = right */
  lat: number;
  region: ElectrodeRegion;
}

export type MontageName = '10-20' | '10-10' | 'PSG';

export const REGION_COLORS: Record<ElectrodeRegion, string> = {
  frontal: '#FF6B6B',
  central: '#4ECDC4',
  temporal: '#FFE66D',
  parietal: '#A8E6CF',
  occipital: '#95B8D1',
  reference: '#DDA0DD',
  ground: '#FF8C42',
};

const E1020: Electrode[] = [
  { id: 'Fz', label: 'Fz', ap: 0.3, lat: 0.5, region: 'frontal' },
  { id: 'Cz', label: 'Cz', ap: 0.5, lat: 0.5, region: 'central' },
  { id: 'Pz', label: 'Pz', ap: 0.7, lat: 0.5, region: 'parietal' },
  { id: 'Fp1', label: 'Fp1', ap: 0.1, lat: 0.35, region: 'frontal' },
  { id: 'Fp2', label: 'Fp2', ap: 0.1, lat: 0.65, region: 'frontal' },
  { id: 'F3', label: 'F3', ap: 0.3, lat: 0.3, region: 'frontal' },
  { id: 'F4', label: 'F4', ap: 0.3, lat: 0.7, region: 'frontal' },
  { id: 'F7', label: 'F7', ap: 0.3, lat: 0.1, region: 'frontal' },
  { id: 'F8', label: 'F8', ap: 0.3, lat: 0.9, region: 'frontal' },
  { id: 'C3', label: 'C3', ap: 0.5, lat: 0.3, region: 'central' },
  { id: 'C4', label: 'C4', ap: 0.5, lat: 0.7, region: 'central' },
  { id: 'T3', label: 'T3', ap: 0.5, lat: 0.1, region: 'temporal' },
  { id: 'T4', label: 'T4', ap: 0.5, lat: 0.9, region: 'temporal' },
  { id: 'T5', label: 'T5', ap: 0.7, lat: 0.1, region: 'temporal' },
  { id: 'T6', label: 'T6', ap: 0.7, lat: 0.9, region: 'temporal' },
  { id: 'P3', label: 'P3', ap: 0.7, lat: 0.3, region: 'parietal' },
  { id: 'P4', label: 'P4', ap: 0.7, lat: 0.7, region: 'parietal' },
  { id: 'O1', label: 'O1', ap: 0.9, lat: 0.35, region: 'occipital' },
  { id: 'O2', label: 'O2', ap: 0.9, lat: 0.65, region: 'occipital' },
  { id: 'A1', label: 'A1', ap: 0.5, lat: 0.0, region: 'reference' },
  { id: 'A2', label: 'A2', ap: 0.5, lat: 1.0, region: 'reference' },
];

const E1010_EXTRA: Electrode[] = [
  { id: 'AFz', label: 'AFz', ap: 0.2, lat: 0.5, region: 'frontal' },
  { id: 'AF3', label: 'AF3', ap: 0.2, lat: 0.35, region: 'frontal' },
  { id: 'AF4', label: 'AF4', ap: 0.2, lat: 0.65, region: 'frontal' },
  { id: 'AF7', label: 'AF7', ap: 0.2, lat: 0.15, region: 'frontal' },
  { id: 'AF8', label: 'AF8', ap: 0.2, lat: 0.85, region: 'frontal' },
  { id: 'F1', label: 'F1', ap: 0.3, lat: 0.4, region: 'frontal' },
  { id: 'F2', label: 'F2', ap: 0.3, lat: 0.6, region: 'frontal' },
  { id: 'F5', label: 'F5', ap: 0.3, lat: 0.2, region: 'frontal' },
  { id: 'F6', label: 'F6', ap: 0.3, lat: 0.8, region: 'frontal' },
  { id: 'FC1', label: 'FC1', ap: 0.4, lat: 0.4, region: 'central' },
  { id: 'FC2', label: 'FC2', ap: 0.4, lat: 0.6, region: 'central' },
  { id: 'FC3', label: 'FC3', ap: 0.4, lat: 0.3, region: 'central' },
  { id: 'FC4', label: 'FC4', ap: 0.4, lat: 0.7, region: 'central' },
  { id: 'FC5', label: 'FC5', ap: 0.4, lat: 0.15, region: 'central' },
  { id: 'FC6', label: 'FC6', ap: 0.4, lat: 0.85, region: 'central' },
  { id: 'FCz', label: 'FCz', ap: 0.4, lat: 0.5, region: 'central' },
  { id: 'FT7', label: 'FT7', ap: 0.4, lat: 0.05, region: 'temporal' },
  { id: 'FT8', label: 'FT8', ap: 0.4, lat: 0.95, region: 'temporal' },
  { id: 'C1', label: 'C1', ap: 0.5, lat: 0.4, region: 'central' },
  { id: 'C2', label: 'C2', ap: 0.5, lat: 0.6, region: 'central' },
  { id: 'C5', label: 'C5', ap: 0.5, lat: 0.2, region: 'central' },
  { id: 'C6', label: 'C6', ap: 0.5, lat: 0.8, region: 'central' },
  { id: 'CP1', label: 'CP1', ap: 0.6, lat: 0.4, region: 'parietal' },
  { id: 'CP2', label: 'CP2', ap: 0.6, lat: 0.6, region: 'parietal' },
  { id: 'CP3', label: 'CP3', ap: 0.6, lat: 0.3, region: 'parietal' },
  { id: 'CP4', label: 'CP4', ap: 0.6, lat: 0.7, region: 'parietal' },
  { id: 'CP5', label: 'CP5', ap: 0.6, lat: 0.15, region: 'parietal' },
  { id: 'CP6', label: 'CP6', ap: 0.6, lat: 0.85, region: 'parietal' },
  { id: 'CPz', label: 'CPz', ap: 0.6, lat: 0.5, region: 'parietal' },
  { id: 'TP7', label: 'TP7', ap: 0.6, lat: 0.05, region: 'temporal' },
  { id: 'TP8', label: 'TP8', ap: 0.6, lat: 0.95, region: 'temporal' },
  { id: 'P1', label: 'P1', ap: 0.7, lat: 0.4, region: 'parietal' },
  { id: 'P2', label: 'P2', ap: 0.7, lat: 0.6, region: 'parietal' },
  { id: 'P5', label: 'P5', ap: 0.7, lat: 0.15, region: 'parietal' },
  { id: 'P6', label: 'P6', ap: 0.7, lat: 0.85, region: 'parietal' },
  { id: 'P7', label: 'P7', ap: 0.7, lat: 0.05, region: 'temporal' },
  { id: 'P8', label: 'P8', ap: 0.7, lat: 0.95, region: 'temporal' },
  { id: 'POz', label: 'POz', ap: 0.8, lat: 0.5, region: 'occipital' },
  { id: 'PO3', label: 'PO3', ap: 0.8, lat: 0.35, region: 'occipital' },
  { id: 'PO4', label: 'PO4', ap: 0.8, lat: 0.65, region: 'occipital' },
  { id: 'PO7', label: 'PO7', ap: 0.8, lat: 0.15, region: 'occipital' },
  { id: 'PO8', label: 'PO8', ap: 0.8, lat: 0.85, region: 'occipital' },
  { id: 'Oz', label: 'Oz', ap: 0.9, lat: 0.5, region: 'occipital' },
  { id: 'Iz', label: 'Iz', ap: 1.0, lat: 0.5, region: 'occipital' },
  { id: 'Nz', label: 'Nz', ap: 0.0, lat: 0.5, region: 'reference' },
];

const E_PSG: Electrode[] = [
  { id: 'F3', label: 'F3', ap: 0.3, lat: 0.3, region: 'frontal' },
  { id: 'F4', label: 'F4', ap: 0.3, lat: 0.7, region: 'frontal' },
  { id: 'C3', label: 'C3', ap: 0.5, lat: 0.3, region: 'central' },
  { id: 'C4', label: 'C4', ap: 0.5, lat: 0.7, region: 'central' },
  { id: 'O1', label: 'O1', ap: 0.9, lat: 0.35, region: 'occipital' },
  { id: 'O2', label: 'O2', ap: 0.9, lat: 0.65, region: 'occipital' },
  { id: 'M1', label: 'M1', ap: 0.55, lat: 0.0, region: 'reference' },
  { id: 'M2', label: 'M2', ap: 0.55, lat: 1.0, region: 'reference' },
  { id: 'E1', label: 'E1 (LOC)', ap: 0.05, lat: 0.25, region: 'reference' },
  { id: 'E2', label: 'E2 (ROC)', ap: 0.05, lat: 0.75, region: 'reference' },
  { id: 'EMG1', label: 'Chin EMG1', ap: 0.02, lat: 0.45, region: 'ground' },
  { id: 'EMG2', label: 'Chin EMG2', ap: 0.02, lat: 0.55, region: 'ground' },
  { id: 'Fpz', label: 'Fpz (Gnd)', ap: 0.1, lat: 0.5, region: 'ground' },
];

export function getElectrodes(montage: MontageName): Electrode[] {
  switch (montage) {
    case '10-20':
      return E1020;
    case '10-10':
      return [...E1020, ...E1010_EXTRA];
    case 'PSG':
      return E_PSG;
  }
}
