/**
 * MediaPipe Face Mesh landmark indices used for EEG electrode placement.
 *
 * The 468-point face mesh provides key anatomical landmarks:
 * - Nasion: bridge of nose between the eyes (landmark 6)
 * - Forehead top: approximates vertex/Cz region (landmark 10)
 * - Left/Right temples: approximate preauricular points (landmarks 234, 454)
 * - Chin: bottom of face (landmark 152)
 * - Face oval: contour landmarks for head size estimation
 *
 * Reference: https://github.com/google/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model_uv_visualization.png
 */

export const LANDMARKS = {
  /** Nasion approximation – bridge of nose between eyes */
  NASION: 6,
  /** Top of forehead – approximates vertex */
  FOREHEAD_TOP: 10,
  /** Left temple / preauricular point */
  LEFT_TEMPLE: 234,
  /** Right temple / preauricular point */
  RIGHT_TEMPLE: 454,
  /** Chin bottom */
  CHIN: 152,
  /** Left ear tragus approximation */
  LEFT_EAR: 127,
  /** Right ear tragus approximation */
  RIGHT_EAR: 356,
  /** Nose tip */
  NOSE_TIP: 1,
  /** Between eyebrows (glabella) */
  GLABELLA: 9,
  /** Left eye outer corner */
  LEFT_EYE_OUTER: 33,
  /** Right eye outer corner */
  RIGHT_EYE_OUTER: 263,
} as const;

/** Face oval contour indices for drawing the head outline. */
export const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379,
  378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127,
  162, 21, 54, 103, 67, 109, 10,
];

/**
 * Calculate Euclidean distance between two 3D landmark points in pixels.
 */
export function landmarkDistance(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  width: number,
  height: number,
): number {
  const dx = (a.x - b.x) * width;
  const dy = (a.y - b.y) * height;
  const dz = (a.z - b.z) * width; // z is roughly same scale as x
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Estimate real-world distance in cm from pixel distance.
 *
 * Uses the known average inter-pupillary distance (~6.3 cm) as a reference
 * to convert pixel measurements to centimeters.
 */
export function pixelsToCm(
  pixelDist: number,
  landmarks: { x: number; y: number; z: number }[],
  width: number,
  height: number,
  ipdCm?: number,
): number {
  const AVG_IPD_CM = ipdCm ?? 6.3;
  const leftEye = landmarks[LANDMARKS.LEFT_EYE_OUTER];
  const rightEye = landmarks[LANDMARKS.RIGHT_EYE_OUTER];
  const ipdPixels = landmarkDistance(leftEye, rightEye, width, height);
  if (ipdPixels < 1) return 0;
  return (pixelDist / ipdPixels) * AVG_IPD_CM;
}
