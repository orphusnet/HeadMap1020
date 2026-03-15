/**
 * Ambient type declarations for the 8th Wall XR8 engine (loaded as global <script>).
 *
 * These cover the subset of the API used by HeadMap:
 *  - FaceController (face tracking pipeline)
 *  - Threejs (Three.js integration pipeline)
 *  - GlTextureRenderer (camera feed rendering)
 *  - XrController (general AR configuration)
 *  - Core run / addCameraPipelineModule
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

interface XR8FaceAttachmentPoints {
  [key: string]: string;
  forehead: string;
  noseBridge: string;
  noseTip: string;
  leftEye: string;
  rightEye: string;
  leftEyebrowInner: string;
  leftEyebrowMiddle: string;
  leftEyebrowOuter: string;
  rightEyebrowInner: string;
  rightEyebrowMiddle: string;
  rightEyebrowOuter: string;
  leftCheek: string;
  rightCheek: string;
  upperLip: string;
  lowerLip: string;
  chin: string;
  leftEarLobe: string;
  rightEarLobe: string;
  leftEarTop: string;
  rightEarTop: string;
  leftEarAttach: string;
  rightEarAttach: string;
}

interface XR8FaceTransform {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
  scale: number;
  /** 4x4 column-major model matrix */
  modelMatrix?: Float32Array;
}

interface XR8FaceFoundDetail {
  id: number;
  transform: XR8FaceTransform;
  attachmentPoints: Record<string, {
    position: { x: number; y: number; z: number };
  }>;
  vertices: Float32Array;
  normals: Float32Array;
}

interface XR8FaceLoadingDetail {
  maxDetections: number;
  pointsPerDetection: number;
  indices: Uint16Array;
  uvs: Float32Array;
}

interface XR8InterpupillaryDistanceDetail {
  id: number;
  interpupillaryDistance: number; // millimeters
}

interface XR8PipelineModule {
  name: string;
  onStart?: (args: any) => void;
  onUpdate?: (args: any) => void;
  onRender?: (args: any) => void;
  onProcessCpu?: (args: any) => void;
  onProcessGpu?: (args: any) => void;
  onBeforeRun?: (args: any) => void;
  onAttach?: (args: any) => void;
  onDetach?: (args: any) => void;
  onException?: (error: any) => void;
  onCanvasSizeChange?: (args: any) => void;
  onDeviceOrientationChange?: (args: any) => void;
  onVideoSizeChange?: (args: any) => void;
  onCameraStatusChange?: (args: any) => void;
  listeners?: {
    event: string;
    process: (detail: any) => void;
  }[];
}

interface XR8ThreejsScene {
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  renderer: import('three').WebGLRenderer;
  cameraTexture?: import('three').Texture;
  GLctx: WebGLRenderingContext | WebGL2RenderingContext;
}

interface XR8FaceControllerCoordinates {
  mirroredDisplay?: boolean;
  origin?: {
    position?: { x: number; y: number; z: number };
    rotation?: { w: number; x: number; y: number; z: number };
  };
  scale?: number;
  axes?: string;
}

interface XR8FaceController {
  configure: (config: {
    meshGeometry?: string[];
    maxDetections?: number;
    enableEars?: boolean;
    nearClip?: number;
    farClip?: number;
    uvType?: string;
    coordinates?: XR8FaceControllerCoordinates;
  }) => void;
  pipelineModule: () => XR8PipelineModule;
  AttachmentPoints: XR8FaceAttachmentPoints;
}

interface XR8Threejs {
  pipelineModule: () => XR8PipelineModule;
  xrScene: () => XR8ThreejsScene;
}

interface XR8GlTextureRenderer {
  pipelineModule: () => XR8PipelineModule;
}

interface XR8XrController {
  configure: (config: any) => void;
  pipelineModule: () => XR8PipelineModule;
  updateCameraProjectionMatrix: (config: any) => void;
}

interface XR8XrConfig {
  camera: () => { FRONT: string; BACK: string };
  device: () => { ANY: string; MOBILE: string };
}

interface XR8Interface {
  FaceController: XR8FaceController;
  Threejs: XR8Threejs;
  GlTextureRenderer: XR8GlTextureRenderer;
  XrController: XR8XrController;
  XrConfig?: XR8XrConfig;
  addCameraPipelineModule: (module: XR8PipelineModule) => void;
  addCameraPipelineModules: (modules: XR8PipelineModule[]) => void;
  removeCameraPipelineModule: (name: string) => void;
  removeCameraPipelineModules: (names: string[]) => void;
  run: (config: { canvas: HTMLCanvasElement; cameraConfig?: any; allowedDevices?: any }) => void;
  stop: () => void;
  pause: () => void;
  resume: () => void;
  isPaused: () => boolean;
  version: () => string;
}

interface XRExtrasInterface {
  AlmostThere: { pipelineModule: () => XR8PipelineModule };
  FullWindowCanvas: { pipelineModule: () => XR8PipelineModule };
  Loading: { pipelineModule: () => XR8PipelineModule };
  RuntimeError: { pipelineModule: () => XR8PipelineModule };
}

declare const XR8: XR8Interface;
declare const XRExtras: XRExtrasInterface;

interface Window {
  XR8: XR8Interface;
  XRExtras: XRExtrasInterface;
}
