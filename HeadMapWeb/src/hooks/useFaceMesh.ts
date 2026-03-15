import { useEffect, useRef, useState, useCallback } from 'react';

export type FacingMode = 'user' | 'environment';

export interface FaceMeshState {
  isLoading: boolean;
  isTracking: boolean;
  error: string | null;
  landmarks: { x: number; y: number; z: number }[] | null;
  /** 4x4 facial transformation matrix (column-major) from MediaPipe */
  transformMatrix: Float32Array | null;
  /** Timestamp (performance.now) when tracking was first lost, null when active */
  trackingLostAt: number | null;
  /** Current camera facing mode */
  facingMode: FacingMode;
}

export interface UseFaceMeshReturn extends FaceMeshState {
  switchCamera: () => void;
  startCamera: () => void;
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';

/**
 * Hook that uses the new MediaPipe Face Landmarker (Tasks Vision API)
 * to detect 478 face landmarks + a 4x4 facial transformation matrix
 * with accurate head pose (yaw/pitch/roll).
 *
 * Supports front/rear camera toggle. Persists last-known landmarks
 * when face tracking is lost so electrode overlay can remain visible.
 */
export function useFaceMesh(
  videoRef: React.RefObject<HTMLVideoElement | null>,
): UseFaceMeshReturn {
  const [state, setState] = useState<FaceMeshState>({
    isLoading: true,
    isTracking: false,
    error: null,
    landmarks: null,
    transformMatrix: null,
    trackingLostAt: null,
    facingMode: 'user',
  });

  const landmarkerRef = useRef<unknown>(null);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(-1);
  const streamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<FacingMode>('user');

  const detect = useCallback(() => {
    const video = videoRef.current;
    const landmarker = landmarkerRef.current as {
      detectForVideo: (
        video: HTMLVideoElement,
        timestamp: number,
      ) => {
        faceLandmarks: { x: number; y: number; z: number }[][];
        facialTransformationMatrixes: Float32Array[];
      };
    } | null;

    if (!video || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(detect);
      return;
    }

    // Only process new frames
    if (video.currentTime !== lastTimeRef.current) {
      lastTimeRef.current = video.currentTime;

      const results = landmarker.detectForVideo(video, performance.now());

      if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        const landmarks = results.faceLandmarks[0];
        const matrix = results.facialTransformationMatrixes?.[0] ?? null;
        setState((s) => ({
          ...s,
          isTracking: true,
          landmarks,
          transformMatrix: matrix,
          trackingLostAt: null,
        }));
      } else {
        // Face lost — keep last landmarks/transformMatrix, record when tracking was lost
        setState((s) => ({
          ...s,
          isTracking: false,
          // DO NOT null landmarks or transformMatrix — persist last known values
          trackingLostAt: s.trackingLostAt ?? performance.now(),
        }));
      }
    }

    rafRef.current = requestAnimationFrame(detect);
  }, [videoRef]);

  /** Open camera stream with the given facing mode */
  const openCamera = useCallback(
    async (video: HTMLVideoElement, facing: FacingMode) => {
      // Stop existing stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera API not available — HTTPS required');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: facing,
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      });

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      lastTimeRef.current = -1; // reset frame dedup
    },
    [],
  );

  /** Toggle between front and rear cameras */
  const switchCamera = useCallback(() => {
    const next: FacingMode =
      facingModeRef.current === 'user' ? 'environment' : 'user';
    facingModeRef.current = next;

    // Clear landmarks from previous camera (different perspective)
    setState((s) => ({
      ...s,
      facingMode: next,
      isTracking: false,
      landmarks: null,
      transformMatrix: null,
      trackingLostAt: null,
    }));

    const video = videoRef.current;
    if (!video) return;

    // Cancel current detection loop while switching
    cancelAnimationFrame(rafRef.current);

    openCamera(video, next)
      .then(() => {
        rafRef.current = requestAnimationFrame(detect);
      })
      .catch((err) => {
        setState((s) => ({
          ...s,
          error:
            err instanceof Error ? err.message : 'Failed to switch camera',
        }));
      });
  }, [videoRef, openCamera, detect]);

  /** Request camera access and start face detection (retry after error) */
  const startCamera = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    cancelAnimationFrame(rafRef.current);
    setState((s) => ({ ...s, error: null }));

    openCamera(video, facingModeRef.current)
      .then(() => {
        setState((s) => ({ ...s, isLoading: false }));
        rafRef.current = requestAnimationFrame(detect);
      })
      .catch((err) => {
        setState((s) => ({
          ...s,
          isLoading: false,
          error:
            err instanceof Error ? err.message : 'Failed to access camera',
        }));
      });
  }, [videoRef, openCamera, detect]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    async function init() {
      try {
        // Dynamic import to avoid blocking module graph
        const { FilesetResolver, FaceLandmarker } = await import(
          '@mediapipe/tasks-vision'
        );

        if (cancelled) return;

        const filesetResolver = await FilesetResolver.forVisionTasks(WASM_URL);

        if (cancelled) return;

        const faceLandmarker = await FaceLandmarker.createFromOptions(
          filesetResolver,
          {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: 'GPU',
            },
            outputFaceBlendshapes: false,
            outputFacialTransformationMatrixes: true,
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.5,
            minFacePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          },
        );

        if (cancelled) return;
        landmarkerRef.current = faceLandmarker;

        await openCamera(video!, facingModeRef.current);

        if (!cancelled) {
          setState((s) => ({ ...s, isLoading: false }));
          rafRef.current = requestAnimationFrame(detect);
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            isLoading: false,
            isTracking: false,
            error:
              err instanceof Error
                ? err.message
                : 'Failed to initialise camera',
            landmarks: null,
            transformMatrix: null,
            trackingLostAt: null,
            facingMode: facingModeRef.current,
          });
        }
      }
    }

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (landmarkerRef.current) {
        (landmarkerRef.current as { close: () => void }).close();
      }
    };
  }, [videoRef, detect, openCamera]);

  return { ...state, switchCamera, startCamera };
}
