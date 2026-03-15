import { useMemo } from 'react';
import { LANDMARKS, landmarkDistance, pixelsToCm } from '../data/landmarks';

export interface HeadMeasurements {
  nasionInionCm: number;
  coronalCm: number;
  circumferenceCm: number;
}

/**
 * Derives head measurements from MediaPipe face landmarks.
 *
 * - Nasion–Inion: estimated as nasion → forehead top × scaling factor
 *   (face mesh only covers the front, so we extrapolate the full distance).
 * - Coronal: left temple → right temple
 * - Circumference: approximated from nasion–inion and coronal using an
 *   ellipsoid formula.
 */
export function useHeadMeasurements(
  landmarks: { x: number; y: number; z: number }[] | null,
  width: number,
  height: number,
  calibration?: { nasionInionScale: number; coronalScale: number; ipdCm: number } | null,
): HeadMeasurements | null {
  return useMemo(() => {
    if (!landmarks || landmarks.length < 468) return null;

    const nasion = landmarks[LANDMARKS.NASION];
    const foreheadTop = landmarks[LANDMARKS.FOREHEAD_TOP];
    const leftTemple = landmarks[LANDMARKS.LEFT_TEMPLE];
    const rightTemple = landmarks[LANDMARKS.RIGHT_TEMPLE];

    // Nasion to forehead-top in pixels
    const nasionToTopPx = landmarkDistance(nasion, foreheadTop, width, height);
    // The face mesh only covers ~40% of the nasion-inion arc (front of head).
    // Multiply by ~2.5 to estimate full nasion-inion distance.
    const nasionInionPx = nasionToTopPx * (calibration?.nasionInionScale ?? 2.5);

    // Coronal distance (left-right across top of head)
    const coronalPx = landmarkDistance(leftTemple, rightTemple, width, height);
    // Temple-to-temple is ~80% of the full coronal arc; scale up
    const fullCoronalPx = coronalPx * (calibration?.coronalScale ?? 1.25);

    // Convert to cm
    const ipdOverride = calibration?.ipdCm;
    const nasionInionCm = pixelsToCm(nasionInionPx, landmarks, width, height, ipdOverride);
    const coronalCm = pixelsToCm(fullCoronalPx, landmarks, width, height, ipdOverride);

    // Approximate head circumference using ellipse perimeter (Ramanujan)
    const a = nasionInionCm / 2;
    const b = coronalCm / 2;
    const circumferenceCm =
      Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

    return {
      nasionInionCm: Math.round(nasionInionCm * 10) / 10,
      coronalCm: Math.round(coronalCm * 10) / 10,
      circumferenceCm: Math.round(circumferenceCm * 10) / 10,
    };
  }, [landmarks, width, height, calibration]);
}
