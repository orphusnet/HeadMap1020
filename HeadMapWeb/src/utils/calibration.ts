/**
 * Claude Vision-based head calibration for EEG electrode placement.
 *
 * Captures a frame from the live camera, sends it to the Anthropic API,
 * and receives per-patient calibration parameters that replace the
 * hardcoded population-average constants used in head model estimation.
 */

// ============================================================================
// Types
// ============================================================================

/**
 * Calibration parameters derived from Claude Vision analysis.
 * Each field overrides a hardcoded population-average constant.
 */
export interface CalibrationParams {
  /** Head radius = earDist × radiusScale (default 0.65) */
  radiusScale: number;
  /** Skull center Y offset = faceHeight × skullCenterYOffset (default 0.25) */
  skullCenterYOffset: number;
  /** Nasion-inion = nasionToTopPx × nasionInionScale (default 2.5) */
  nasionInionScale: number;
  /** Full coronal = coronalPx × coronalScale (default 1.25) */
  coronalScale: number;
  /** Inter-pupillary distance in cm (default 6.3) */
  ipdCm: number;
  /** Head shape classification */
  headShape: 'brachycephalic' | 'mesocephalic' | 'dolichocephalic';
  /** Confidence score 0–1 */
  confidence: number;
  /**
   * Optional per-electrode position offsets from AI analysis.
   * Each entry: electrode ID → [dx, dy, dz] in head-local coordinates.
   * +X = right, +Y = up (vertex), +Z = forward (nasion).
   * Values are fractions of head radius (±0.15 max).
   */
  electrodeOffsets?: Record<string, [number, number, number]>;
}

export const DEFAULT_CALIBRATION: CalibrationParams = {
  radiusScale: 0.65,
  skullCenterYOffset: 0.20,
  nasionInionScale: 2.5,
  coronalScale: 1.25,
  ipdCm: 6.3,
  headShape: 'mesocephalic',
  confidence: 0,
};

export interface CalibrationError {
  type: 'no_api_key' | 'api_error' | 'parse_error' | 'network_error';
  message: string;
}

export type CalibrationResult =
  | { ok: true; params: CalibrationParams }
  | { ok: false; error: CalibrationError };

// ============================================================================
// Frame capture
// ============================================================================

/**
 * Capture a single frame from the video element as a base64-encoded JPEG.
 * Returns the base64 string without the data URI prefix.
 */
export function captureFrame(video: HTMLVideoElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return dataUrl.split(',')[1];
}

// ============================================================================
// Claude API prompt
// ============================================================================

const CALIBRATION_PROMPT = `You are analyzing a frontal photograph of a human head to estimate craniometric proportions for EEG electrode placement.

Analyze the face in this image and provide calibration parameters. Focus on:

1. HEAD SHAPE: Classify as brachycephalic (wide/round), mesocephalic (average), or dolichocephalic (narrow/elongated).
   - Look at the face width-to-height ratio. Wider faces suggest brachycephalic skulls.

2. RADIUS SCALE (default 0.65): Maps ear-to-ear (temple) pixel distance to head radius. Must account for the full skull extending beyond the visible face mesh (hair hides the true skull extent).
   - Brachycephalic: 0.68–0.75 (wider skull relative to temple width)
   - Dolichocephalic: 0.58–0.63 (narrower skull)
   - More hair coverage: increase toward 0.70+ (skull extends further beyond visible face)
   - Range: 0.55 to 0.80

3. SKULL CENTER Y OFFSET (default 0.20): Upward shift of skull center from nasion-forehead midpoint, as fraction of face height. Hair pushes the forehead landmark (hairline) down, so the center must shift up to represent the true skull.
   - Full hair: increase toward 0.25–0.30
   - Bald/receding hairline: decrease toward 0.10–0.15
   - Range: 0.05 to 0.35

4. NASION-INION SCALE (default 2.5): Multiplier from nasion-to-forehead-top distance to full nasion-inion arc.
   - Dolichocephalic (elongated): 2.7–2.9
   - Brachycephalic (round): 2.2–2.4
   - Range: 2.0 to 3.0

5. CORONAL SCALE (default 1.25): Multiplier from temple-to-temple to full coronal arc.
   - Brachycephalic: 1.30–1.35
   - Dolichocephalic: 1.15–1.20
   - Range: 1.10 to 1.40

6. IPD (default 6.3 cm): Inter-pupillary distance estimate.
   - Narrower faces: 5.5–6.0 cm
   - Wider faces: 6.5–7.0 cm
   - Range: 5.0 to 7.5

7. CONFIDENCE: Your confidence in this analysis (0.0 to 1.0).
   - Lower if: face partially occluded, extreme angle, poor lighting, blurry.
   - Higher if: clear frontal view, good lighting, face fully visible.

8. ELECTRODE OFFSETS: Per-electrode position corrections for visible frontal electrodes.
   Coordinate system: +X = patient's right, +Y = up toward vertex, +Z = forward toward nasion.
   Values are fractions of head radius (range: -0.15 to +0.15). Only include electrodes where you detect meaningful deviation from standard placement. Consider:
   - Facial asymmetry (shifts Fp1/Fp2/F3/F4 laterally)
   - Brow ridge prominence (pushes Fp1/Fp2 forward in Z)
   - Forehead height (shifts Fz/Fp1/Fp2 in Y)
   - Temple depth (shifts F7/F8 in Z)
   Valid electrode IDs: Fp1, Fp2, F3, F4, F7, F8, Fz, AF3, AF4, AF7, AF8, AFz
   Format: {"electrodeId": [dx, dy, dz], ...}

Respond with ONLY a JSON object (no markdown, no explanation):
{"radiusScale": <number>, "skullCenterYOffset": <number>, "nasionInionScale": <number>, "coronalScale": <number>, "ipdCm": <number>, "headShape": "<brachycephalic|mesocephalic|dolichocephalic>", "confidence": <number>, "electrodeOffsets": {"Fp1": [dx, dy, dz], ...}}`;

// ============================================================================
// API call
// ============================================================================

/**
 * Send a captured frame to Claude for head calibration analysis.
 * Uses the Vite dev server proxy at /api/claude → api.anthropic.com.
 */
export async function calibrateWithClaude(
  imageBase64: string,
  apiKey: string,
): Promise<CalibrationResult> {
  if (!apiKey.trim()) {
    return { ok: false, error: { type: 'no_api_key', message: 'API key is required' } };
  }

  try {
    const response = await fetch('/api/claude', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-dangerous-direct-browser-access': 'true',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 512,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: imageBase64,
                },
              },
              {
                type: 'text',
                text: CALIBRATION_PROMPT,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      return {
        ok: false,
        error: {
          type: 'api_error',
          message: `API returned ${response.status}: ${errorBody.slice(0, 200)}`,
        },
      };
    }

    const data = await response.json();
    const text: string = data.content?.[0]?.text ?? '';
    return parseCalibrationResponse(text);
  } catch (err) {
    return {
      ok: false,
      error: {
        type: 'network_error',
        message: err instanceof Error ? err.message : 'Network request failed',
      },
    };
  }
}

// ============================================================================
// Response parsing
// ============================================================================

/** Whitelist of electrode IDs that can have AI offsets */
const ALLOWED_OFFSET_ELECTRODES = new Set([
  'Fp1', 'Fp2', 'F3', 'F4', 'F7', 'F8', 'Fz',
  'AF3', 'AF4', 'AF7', 'AF8', 'AFz',
]);

function parseCalibrationResponse(text: string): CalibrationResult {
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { ok: false, error: { type: 'parse_error', message: 'No JSON found in response' } };
    }

    const raw = JSON.parse(jsonMatch[0]);

    const params: CalibrationParams = {
      radiusScale: clamp(Number(raw.radiusScale) || 0.65, 0.55, 0.80),
      skullCenterYOffset: clamp(Number(raw.skullCenterYOffset) || 0.20, 0.05, 0.35),
      nasionInionScale: clamp(Number(raw.nasionInionScale) || 2.5, 2.0, 3.0),
      coronalScale: clamp(Number(raw.coronalScale) || 1.25, 1.10, 1.40),
      ipdCm: clamp(Number(raw.ipdCm) || 6.3, 5.0, 7.5),
      headShape: validateHeadShape(raw.headShape),
      confidence: clamp(Number(raw.confidence) || 0.5, 0, 1),
    };

    // Parse per-electrode offsets if present
    const electrodeOffsets = parseElectrodeOffsets(raw.electrodeOffsets);
    if (electrodeOffsets) {
      params.electrodeOffsets = electrodeOffsets;
    }

    return { ok: true, params };
  } catch {
    return { ok: false, error: { type: 'parse_error', message: 'Failed to parse calibration response' } };
  }
}

/**
 * Parse and validate per-electrode offsets from Claude's response.
 * Only allows whitelisted electrode IDs and clamps values to ±0.15.
 */
function parseElectrodeOffsets(
  raw: unknown,
): Record<string, [number, number, number]> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;

  const result: Record<string, [number, number, number]> = {};
  let hasEntries = false;

  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    // Only allow whitelisted electrode IDs
    if (!ALLOWED_OFFSET_ELECTRODES.has(id)) continue;

    // Validate array format: [number, number, number]
    if (!Array.isArray(value) || value.length !== 3) continue;
    const nums = value.map(Number);
    if (nums.some(isNaN)) continue;

    // Clamp each component to ±0.15
    const clamped: [number, number, number] = [
      clamp(nums[0], -0.15, 0.15),
      clamp(nums[1], -0.15, 0.15),
      clamp(nums[2], -0.15, 0.15),
    ];

    // Skip trivially small offsets
    const magnitude = Math.sqrt(clamped[0] ** 2 + clamped[1] ** 2 + clamped[2] ** 2);
    if (magnitude < 0.001) continue;

    result[id] = clamped;
    hasEntries = true;
  }

  return hasEntries ? result : undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function validateHeadShape(s: unknown): CalibrationParams['headShape'] {
  if (s === 'brachycephalic' || s === 'mesocephalic' || s === 'dolichocephalic') return s;
  return 'mesocephalic';
}

// ============================================================================
// localStorage persistence
// ============================================================================

const STORAGE_KEY = 'headmap_calibration';
const API_KEY_STORAGE = 'headmap_api_key';

export function loadCalibration(): CalibrationParams | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (typeof parsed.radiusScale === 'number') return parsed as CalibrationParams;
    return null;
  } catch {
    return null;
  }
}

export function saveCalibration(params: CalibrationParams): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
}

export function clearCalibration(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Load API key: env var takes priority, then localStorage.
 * Set VITE_ANTHROPIC_API_KEY in HeadMapWeb/.env for auto-calibration.
 */
export function loadApiKey(): string {
  const envKey = import.meta.env.VITE_ANTHROPIC_API_KEY;
  if (envKey && typeof envKey === 'string' && envKey.trim()) return envKey.trim();
  return localStorage.getItem(API_KEY_STORAGE) ?? '';
}

/** Returns true if an API key is available (env or localStorage) */
export function hasApiKey(): boolean {
  return loadApiKey().length > 0;
}

export function saveApiKey(key: string): void {
  localStorage.setItem(API_KEY_STORAGE, key);
}
