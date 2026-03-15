import { useEffect, useRef, useCallback, useState } from 'react';
import type { CalibrationParams } from '../utils/calibration';
import {
  hasApiKey,
  loadApiKey,
  captureFrame,
  calibrateWithClaude,
  saveCalibration,
} from '../utils/calibration';

interface UseAutoCalibrateOptions {
  /** Video element ref for frame capture */
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Whether face tracking is currently active */
  isTracking: boolean;
  /** Current calibration (skip auto-cal if already calibrated) */
  currentCalibration: CalibrationParams | null;
  /** Callback when calibration completes */
  onCalibrated: (params: CalibrationParams) => void;
}

/**
 * Auto-calibrates using Claude Vision when:
 * 1. An API key is available (from .env or localStorage)
 * 2. Face tracking is active (face detected)
 * 3. No existing calibration is loaded
 *
 * Waits a short delay after tracking starts to ensure stable face detection,
 * then captures a frame and sends it to Claude. Only runs once per session.
 */
export function useAutoCalibrate({
  videoRef,
  isTracking,
  currentCalibration,
  onCalibrated,
}: UseAutoCalibrateOptions) {
  const hasAttempted = useRef(false);
  const [status, setStatus] = useState<'idle' | 'waiting' | 'calibrating' | 'done' | 'error'>('idle');

  const runCalibration = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;

    const apiKey = loadApiKey();
    if (!apiKey) return;

    setStatus('calibrating');

    try {
      const base64 = captureFrame(video);
      const result = await calibrateWithClaude(base64, apiKey);

      if (result.ok) {
        saveCalibration(result.params);
        onCalibrated(result.params);
        setStatus('done');
      } else {
        console.warn('[AutoCalibrate] Failed:', result.error.message);
        setStatus('error');
      }
    } catch (err) {
      console.warn('[AutoCalibrate] Error:', err);
      setStatus('error');
    }
  }, [videoRef, onCalibrated]);

  useEffect(() => {
    // Skip if already attempted, already calibrated, no API key, or not tracking
    if (hasAttempted.current) return;
    if (currentCalibration) return;
    if (!hasApiKey()) return;
    if (!isTracking) return;

    hasAttempted.current = true;
    setStatus('waiting');

    // Wait 1.5s after first face detection for stable tracking
    const timer = setTimeout(() => {
      runCalibration();
    }, 1500);

    return () => clearTimeout(timer);
  }, [isTracking, currentCalibration, runCalibration]);

  return { autoCalStatus: status };
}
