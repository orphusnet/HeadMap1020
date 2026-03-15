/**
 * HeadMap AR — 8th Wall + Three.js Entry Point
 */

import * as THREE from 'three';
import { electrodeOverlayPipelineModule } from './pipelines/electrodeOverlayPipeline';
import { createUI, updateTrackingStatus, updateMeasurements, isDebugVisible } from './ui/controls';

// XR8's ThreeJS pipeline module requires THREE on the global window object.
(window as unknown as Record<string, unknown>).THREE = THREE;

// ---- On-screen debug log (visible on mobile) ----

function showDebug(msg: string, isError = false) {
  console.log('[HeadMap]', msg);
  let el = document.getElementById('hm-debug');
  if (!el) {
    el = document.createElement('div');
    el.id = 'hm-debug';
    el.style.cssText =
      'position:fixed;top:60px;left:8px;right:60px;z-index:9999;' +
      'background:rgba(0,0,0,0.85);color:#0f0;font:11px/1.4 monospace;' +
      'padding:8px;border-radius:6px;max-height:40vh;overflow-y:auto;' +
      'pointer-events:auto;word-wrap:break-word;' +
      '-webkit-overflow-scrolling:touch;' +
      'user-select:text;-webkit-user-select:text;';
    document.body.appendChild(el);
  }
  // Respect toggle state
  const visible = isDebugVisible();
  el.style.display = visible ? 'block' : 'none';

  const line = document.createElement('div');
  line.textContent = `${new Date().toLocaleTimeString()} ${msg}`;
  if (isError) line.style.color = '#f55';
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

// Global error catcher
window.addEventListener('error', (e) => {
  showDebug(`UNCAUGHT: ${e.message} (${e.filename}:${e.lineno})`, true);
});
window.addEventListener('unhandledrejection', (e) => {
  showDebug(`UNHANDLED REJECTION: ${e.reason}`, true);
});

// ---- Wait for XR8 to be ready ----

function waitForXR8(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.XR8) {
      showDebug('XR8 already available');
      resolve();
      return;
    }
    let resolved = false;
    const interval = setInterval(() => {
      if (window.XR8) {
        resolved = true;
        clearInterval(interval);
        showDebug('XR8 loaded');
        resolve();
      }
    }, 100);
    setTimeout(() => {
      if (!resolved) {
        clearInterval(interval);
        reject(new Error('XR8 engine failed to load within 15 seconds'));
      }
    }, 15000);
  });
}

// ---- Tracking Status Pipeline Module ----

function trackingStatusPipelineModule(): XR8PipelineModule {
  return {
    name: 'tracking-status',
    listeners: [
      {
        event: 'facecontroller.facefound',
        process: () => {
          updateTrackingStatus(true);
          updateMeasurements();
          showDebug('Face found');
        },
      },
      {
        event: 'facecontroller.faceupdated',
        process: () => {
          updateMeasurements();
        },
      },
      {
        event: 'facecontroller.facelost',
        process: () => {
          updateTrackingStatus(false);
          showDebug('Face lost');
        },
      },
    ],
  };
}

// ---- Custom error-capturing pipeline module ----
// Replaces XRExtras.RuntimeError to show the actual error message on-screen.

function errorCapturePipelineModule(): XR8PipelineModule {
  return {
    name: 'error-capture',
    onException: (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      showDebug(`XR8 EXCEPTION: ${msg}`, true);
      console.error('[HeadMap] XR8 exception:', error);
    },
  };
}

// ---- Main Init ----

async function init() {
  showDebug('Initializing...');

  // Create UI overlay
  createUI();

  // Wait for XR8 engine to load
  try {
    await waitForXR8();
  } catch (err) {
    showDebug(`${err}`, true);
    updateTrackingStatus(false);
    return;
  }

  showDebug(`XR8 version: ${XR8.version()}`);

  // Get the canvas element
  const canvas = document.getElementById('xr-canvas') as HTMLCanvasElement;
  if (!canvas) {
    showDebug('Canvas #xr-canvas not found!', true);
    return;
  }

  try {
    // Tell XR8 where to find its resource files (TFLite models, workers, etc.)
    // The resources directory is at /xr/resources/ relative to the page origin.
    const resourceUrl = `${window.location.origin}/xr/resources/`;
    showDebug(`Resource URL: ${resourceUrl}`);

    // Configure face controller
    // coordinates.mirroredDisplay is REQUIRED — without it the internal config
    // object is null and the engine crashes reading '.mirroredDisplay'.
    XR8.FaceController.configure({
      meshGeometry: ['face', 'eyes', 'mouth'],
      maxDetections: 1,
      enableEars: true,
      coordinates: {
        mirroredDisplay: true,
      },
    });
    showDebug('FaceController configured');

    // Register all pipeline modules
    XR8.addCameraPipelineModules([
      // Core rendering
      XR8.GlTextureRenderer.pipelineModule(),     // Camera feed
      XR8.Threejs.pipelineModule(),                // Three.js scene
      XR8.FaceController.pipelineModule(),         // Face detection + tracking

      // App modules
      electrodeOverlayPipelineModule(),            // Electrode overlay
      trackingStatusPipelineModule(),              // UI status updates

      // UX helpers — use our custom error module instead of XRExtras.RuntimeError
      XRExtras.FullWindowCanvas.pipelineModule(),  // Full-screen canvas
      XRExtras.Loading.pipelineModule(),           // Loading spinner
      errorCapturePipelineModule(),                // Show errors on-screen
    ]);
    showDebug('Pipeline modules registered');

    // The Three.js face session manager internally calls
    // XR8.XrController.updateCameraProjectionMatrix(). If the XrController
    // object is null (e.g. SLAM chunk not loaded), this crashes.  Provide a
    // lightweight stub so the call succeeds harmlessly.
    if (!XR8.XrController) {
      showDebug('XrController not loaded — injecting stub');
      (XR8 as any).XrController = {
        updateCameraProjectionMatrix: () => {},
        configure: () => {},
        pipelineModule: () => ({ name: 'xrcontroller-stub' }),
      };
    } else if (typeof XR8.XrController.updateCameraProjectionMatrix !== 'function') {
      showDebug('XrController.updateCameraProjectionMatrix missing — patching');
      (XR8.XrController as any).updateCameraProjectionMatrix = () => {};
    }

    // Start the XR session
    // cameraConfig.direction = FRONT is required for face tracking (selfie cam).
    const runConfig: Record<string, unknown> = { canvas };
    if (XR8.XrConfig) {
      runConfig.cameraConfig = { direction: XR8.XrConfig.camera().FRONT };
      runConfig.allowedDevices = XR8.XrConfig.device().ANY;
      showDebug('XR8.XrConfig available — camera=FRONT');
    } else {
      showDebug('XR8.XrConfig not found — using defaults');
    }
    XR8.run(runConfig as any);
    showDebug('XR8.run() called — waiting for camera...');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    showDebug(`Error starting XR: ${msg}`, true);
    console.error('[HeadMap] Error starting XR session:', err);
  }
}

// ---- Bootstrap ----

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
