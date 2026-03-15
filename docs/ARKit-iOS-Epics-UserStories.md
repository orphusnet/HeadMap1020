# HeadMap AR — ARKit iOS App
## Epics & User Stories

> Platform: iOS 16+ | Language: Swift | Frameworks: ARKit, RealityKit, Vision, SwiftUI
> Requirement: macOS + Xcode 15+ | Device: iPhone XS+ (A12 Bionic or later)

---

## Epic 1: Project Setup & AR Foundation

### US-1.1 — Xcode Project Scaffold
**As a** developer,
**I want** a clean Xcode project with SwiftUI + ARKit configured,
**So that** I have a solid foundation for the AR electrode overlay app.

**Acceptance Criteria:**
- Xcode project created with SwiftUI lifecycle
- Deployment target iOS 16+
- ARKit and RealityKit frameworks linked
- Camera usage description in Info.plist (`NSCameraUsageDescription`)
- App runs on device and shows a blank AR camera view

**Technical Notes:**
- Use `ARView` from RealityKit wrapped in `UIViewRepresentable` for SwiftUI
- Alternatively, use `ARSCNView` (SceneKit) for more direct 3D control
- Project name: `HeadMapAR`

---

### US-1.2 — Rear Camera AR Session
**As an** EEG technician,
**I want** the app to use the rear (world-facing) camera,
**So that** I can point the phone at a patient in front of me while placing electrodes.

**Acceptance Criteria:**
- AR session uses `ARWorldTrackingConfiguration` (rear camera)
- Camera feed is displayed full-screen
- Session handles interruptions (phone call, app backgrounding) gracefully
- Works in portrait and landscape orientations

**Technical Notes:**
- `ARFaceTrackingConfiguration` only works with the FRONT TrueDepth camera
- For rear-camera face detection, use `ARWorldTrackingConfiguration` + Vision framework
- iOS 14+ supports rear-camera face tracking on A12+ devices via `ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth)`
- Alternative: capture frames from AR session and run `VNDetectFaceLandmarksRequest`

---

## Epic 2: Face Detection & Head Pose (Rear Camera)

### US-2.1 — Vision Framework Face Detection
**As a** developer,
**I want** to detect faces in the rear camera feed using the Vision framework,
**So that** I can locate the patient's head for electrode overlay.

**Acceptance Criteria:**
- Each AR frame is processed through `VNDetectFaceLandmarksRequest`
- Face bounding box is detected and tracked across frames
- 2D facial landmarks (eyes, nose, mouth, jawline, eyebrows) are extracted
- Detection runs at 15+ FPS without blocking the main thread
- Handles cases where face is not detected (show "No face detected" badge)

**Technical Notes:**
- Use `ARSession.delegate` to get `ARFrame` in `session(_:didUpdate:)`
- Convert `ARFrame.capturedImage` (CVPixelBuffer) to `VNImageRequestHandler`
- Run `VNDetectFaceLandmarksRequest` + `VNDetectFaceRectanglesRequest`
- Process on a background `DispatchQueue` to maintain frame rate
- `VNFaceLandmarks2D` provides 76 landmark points

---

### US-2.2 — 3D Head Pose Estimation
**As a** developer,
**I want** to estimate the 3D head pose (yaw, pitch, roll) from detected landmarks,
**So that** electrodes can be projected correctly for any viewing angle.

**Acceptance Criteria:**
- Yaw (left-right rotation), pitch (up-down), and roll are computed
- Head pose is accurate for frontal, lateral (left/right profile), and oblique views
- Pose estimation updates smoothly without jitter
- Fallback when pose cannot be reliably estimated

**Technical Notes:**
- Option A: Use `solvePnP` from OpenCV (via Swift wrapper) with a 3D face model
- Option B: Use ARKit's `ARFaceAnchor` properties if front camera is acceptable as fallback
- Option C: Train a custom Core ML model for head pose regression from landmarks
- Option D: Use the geometric relationship between face landmarks to estimate orientation
  - Nose tip vs face center offset -> yaw
  - Forehead-chin distance vs face width -> pitch
  - Eye line angle -> roll
- Apply temporal smoothing (exponential moving average) to reduce jitter

---

### US-2.3 — Head Model Construction
**As a** developer,
**I want** to build a 3D spherical head model from detected facial features,
**So that** electrode positions can be mapped onto the skull surface.

**Acceptance Criteria:**
- Head center is estimated above the face (skull extends above forehead)
- Head radius is derived from ear-to-ear or temple-to-temple distance
- Model accounts for skull being larger than the visible face mesh
- Orientation vectors (right, up, forward) define the head's local coordinate system

**Technical Notes:**
- Skull center: shift upward from forehead landmark by ~25% of face height
- Radius: ~0.65x the inter-temple distance
- Use IPD (interpupillary distance, ~6.3cm average) as real-world scale reference
- Forward vector: from center through nose direction
- Right vector: from left temple to right temple
- Up vector: cross product of forward and right

---

## Epic 3: ACNS-Standard Electrode Positioning

### US-3.1 — 10-20 Electrode Coordinate System
**As an** EEG technician,
**I want** electrode positions to follow ACNS guidelines,
**So that** the overlay matches the standard I was trained on.

**Acceptance Criteria:**
- All 21 standard 10-20 positions are defined in spherical coordinates
- Positions follow the percentage-based measurement system:
  - Midline (Fz, Cz, Pz): 10%-20%-20%-20%-20%-10% from nasion to inion
  - Circumferential ring (Fp1/2, F7/8, T3/4, T5/6, O1/2): at the equator (theta=90 degrees)
  - Coronal lines: 10%-20%-20%-20%-20%-10% from preauricular points
- Reference electrodes A1, A2 at theta=100 degrees (below equator, at ears)

**Technical Notes:**
- Use spherical coordinates: theta (polar angle from vertex Cz) and phi (azimuthal from nasion)
- Key positions (theta, phi):
  - Cz: (0, 0) — vertex
  - Fz: (45, 0) — frontal midline
  - Pz: (45, 180) — parietal midline
  - Fp1: (90, 342), Fp2: (90, 18) — frontal pole
  - F3: (58, 321), F4: (58, 39) — frontal
  - C3: (46, 270), C4: (46, 90) — central
  - P3: (58, 219), P4: (58, 141) — parietal
  - O1: (90, 198), O2: (90, 162) — occipital
  - F7: (90, 306), F8: (90, 54) — anterior temporal
  - T3: (90, 270), T4: (90, 90) — mid-temporal
  - T5: (90, 234), T6: (90, 126) — posterior temporal
  - A1: (100, 270), A2: (100, 90) — auricular reference
- Reference: ACNS Guideline 2, Towle et al. 1993, Lagerlund et al. 1994

---

### US-3.2 — 10-10 Extended Electrode System
**As an** EEG technician,
**I want** the option to display 10-10 (modified combinatorial) positions,
**So that** I can use the app for high-density EEG setups.

**Acceptance Criteria:**
- 10-10 system adds ~44 additional electrode positions between the 10-20 sites
- Positions include: AF3/4/7/8, F1/2/5/6, FC1-6, FT7/8, C1/2/5/6, CP1-6, TP7/8, P1/2/5/6, PO3/4/7/8, Oz, Fpz, etc.
- Selectable as a separate montage option

---

### US-3.3 — PSG Electrode Montage
**As a** sleep technologist,
**I want** PSG-specific electrode positions displayed,
**So that** I can set up polysomnography studies using the app.

**Acceptance Criteria:**
- PSG montage includes: F3, F4, C3, C4, O1, O2, M1, M2, E1, E2, Chin1, Chin2, Chin3
- EOG electrodes (E1, E2) are positioned near the outer canthi of each eye
- Chin EMG electrodes are positioned on the mentalis/submentalis muscles
- Mastoid references (M1, M2) are behind the ears

---

### US-3.4 — Montage Selector UI
**As an** EEG technician,
**I want** to switch between 10-20, 10-10, and PSG montages,
**So that** I can use the appropriate electrode set for my current procedure.

**Acceptance Criteria:**
- Three montage buttons: "10-20", "10-10", "PSG"
- Active montage is visually highlighted
- Switching montages instantly updates the electrode overlay
- Default montage is 10-20

---

## Epic 4: Electrode Overlay Rendering

### US-4.1 — 3D-to-2D Electrode Projection
**As a** developer,
**I want** to project 3D electrode positions onto the 2D camera view,
**So that** electrodes appear to be placed on the patient's head.

**Acceptance Criteria:**
- Each electrode's spherical coordinates are converted to head-local 3D Cartesian coordinates
- 3D positions are transformed to screen coordinates using the head model
- Electrodes that face away from the camera are hidden (back-face culling)
- Visibility threshold ensures smooth fade-in/out at the edges

**Technical Notes:**
- Spherical to Cartesian: x = sin(theta)*sin(phi), y = cos(theta), z = sin(theta)*cos(phi)
- World position = head_center + radius * (lx * right + ly * up + lz * forward)
- Visibility = dot product of surface normal with camera forward direction
- Hide electrodes with visibility < -0.2 (slightly behind the silhouette)
- In ARKit, can use `SCNNode` or RealityKit `Entity` positioned in 3D space for true AR

---

### US-4.2 — Electrode Visual Design
**As an** EEG technician,
**I want** electrodes to be clearly visible with labels,
**So that** I can identify each position at a glance.

**Acceptance Criteria:**
- Each electrode rendered as a colored dot with its name label
- Dot size varies with depth (closer = larger, further = smaller): 3-7px range
- Opacity varies with visibility (fully facing = opaque, edge = semi-transparent)
- Color coding by electrode group:
  - Midline: cyan/teal
  - Frontal: blue
  - Central: green
  - Parietal: yellow
  - Occipital: red
  - Temporal: orange
  - Reference/EOG/EMG: gray/white
- Labels are readable against the camera background (white text with dark shadow/outline)

**Technical Notes:**
- For 2D overlay: Use Core Graphics (`CGContext`) drawing on a transparent `UIView`
- For 3D AR: Use `SCNSphere` nodes with `SCNText` billboarded labels
- 3D approach is preferred as ARKit handles occlusion and perspective natively

---

### US-4.3 — Depth-Aware Rendering
**As an** EEG technician,
**I want** closer electrodes to appear larger and more prominent,
**So that** I can perceive the 3D arrangement on the head.

**Acceptance Criteria:**
- Electrode dot radius scales with projected depth (3px far, 7px near)
- Opacity scales with visibility (0.3 at edges, 1.0 when fully facing camera)
- Electrodes behind the head are completely hidden
- Smooth transitions when rotating around the head

---

## Epic 5: Patient Privacy Protection

### US-5.1 — Privacy Band Over Eyes
**As a** healthcare provider,
**I want** a black band automatically drawn over the patient's eyes,
**So that** patient privacy is protected in any screenshots or recordings.

**Acceptance Criteria:**
- Black semi-transparent band covers both eyes from temple to temple
- Band follows head rotation and position in real-time
- Band is wide enough to fully obscure eye region with vertical padding
- Band renders above the camera feed but below electrode markers

**Technical Notes:**
- Use eye contour landmarks from Vision framework to determine band position
- Left eye outer corner to right eye outer corner defines the horizontal extent
- Add ~80% horizontal padding and ~120% vertical padding for full coverage
- Fill with black at 85% opacity

---

## Epic 6: Head Measurements Display

### US-6.1 — Real-Time Head Measurements
**As an** EEG technician,
**I want** to see estimated head measurements (nasion-inion, coronal, circumference),
**So that** I can verify the app's calibration and plan electrode spacing.

**Acceptance Criteria:**
- Nasion-to-inion distance displayed in centimeters
- Coronal (preauricular-to-preauricular) distance displayed
- Head circumference estimate displayed
- Measurements update in real-time as the face is tracked
- Dash shown ("—") when no face is detected

**Technical Notes:**
- Use interpupillary distance (IPD ~6.3cm) as the real-world scale reference
- Nasion-inion: arc along midline from nasion landmark to estimated inion position
- Coronal: arc from left preauricular to right preauricular through vertex
- Circumference: arc around the equator (Fp-T-O-T ring)
- Display in the bottom panel below the camera view

---

## Epic 7: ARKit 3D Enhancements (iOS-Specific)

### US-7.1 — RealityKit 3D Electrode Anchors
**As a** developer,
**I want** to place electrodes as 3D entities in AR space using RealityKit,
**So that** they appear to physically exist on the patient's head with proper perspective.

**Acceptance Criteria:**
- Each electrode is a `ModelEntity` (small sphere) positioned in 3D world space
- Labels are billboarded `MeshResource.generateText()` entities
- Electrodes move and rotate with the detected head
- Proper occlusion: electrodes behind the head are naturally hidden by the head
- Performance: 60 FPS with all electrodes rendered

**Technical Notes:**
- Create an `AnchorEntity` at the estimated head center
- Child entities for each electrode, offset by spherical-to-cartesian position * radius
- Update anchor transform each frame based on Vision + pose estimation
- Use RealityKit's built-in occlusion or implement manual back-face culling
- Consider `ARMeshAnchor` (LiDAR) for real head surface occlusion on Pro models

---

### US-7.2 — LiDAR-Enhanced Head Tracking (iPhone Pro)
**As a** developer,
**I want** to use LiDAR data when available for precise head surface mapping,
**So that** electrode positions match the actual head shape, not just a sphere.

**Acceptance Criteria:**
- On LiDAR-equipped devices (iPhone 12 Pro+), use scene mesh for head surface
- Electrodes snap to the actual head surface mesh instead of a sphere approximation
- Graceful fallback to spherical model on non-LiDAR devices
- Scene reconstruction enabled via `ARWorldTrackingConfiguration.sceneReconstruction = .mesh`

**Technical Notes:**
- Enable `sceneReconstruction = .meshWithClassification`
- Find mesh anchors classified as face/head
- Ray-cast from electrode's ideal position to find nearest point on mesh surface
- This gives much more accurate placement for non-spherical head shapes

---

### US-7.3 — Person Occlusion
**As an** EEG technician,
**I want** the electrode overlay to properly occlude behind the patient's head,
**So that** I only see electrodes on the visible surface.

**Acceptance Criteria:**
- Electrodes behind the head are hidden by the head itself (not just by normal culling)
- Uses ARKit's people occlusion when available
- Smooth transitions at occlusion boundaries

**Technical Notes:**
- Enable `frameSemantics = .personSegmentation` on A12+ devices
- ARKit provides a segmentation mask separating person from background
- Use the depth map for proper electrode-behind-head occlusion
- Fallback: use the dot-product visibility method from the web version

---

## Epic 8: Core ML AI Enhancements

### US-8.1 — Head Shape Estimation Model
**As a** developer,
**I want** a Core ML model that estimates individual head shape parameters,
**So that** electrode positions adapt to each patient's unique head morphology.

**Acceptance Criteria:**
- Model takes facial landmarks as input and predicts head shape parameters
- Output includes: anterior-posterior length, lateral width, vertical height ratios
- Electrode positions adjust based on predicted head shape (not just a perfect sphere)
- Model runs in < 10ms per frame on A12+ Neural Engine

**Technical Notes:**
- Train on 3D head scan datasets (e.g., CAESAR anthropometric database)
- Input: 76 Vision landmarks (normalized) + face bounding box aspect ratio
- Output: 3-5 shape parameters (ellipsoid radii ratios)
- Convert trained model to Core ML using `coremltools`
- Run on Neural Engine via `MLModel.predict()` for maximum performance

---

### US-8.2 — Electrode Position Refinement via ML
**As a** developer,
**I want** ML-based correction of electrode positions based on visible head features,
**So that** positions are more accurate than pure geometric estimation.

**Acceptance Criteria:**
- Model learns the mapping from facial landmarks to precise electrode positions
- Trained on data from EEG labs with known electrode placements
- Corrections applied as offsets to the geometric spherical positions
- Can be toggled on/off for comparison

**Technical Notes:**
- Approach: train regression model on (landmarks, head_pose) -> electrode_screen_positions
- Dataset: collect from EEG labs with motion-capture marked electrode positions
- Could use transfer learning from a pre-trained face model
- Apply corrections as small delta offsets to the geometric projection

---

## Epic 9: User Experience & Polish

### US-9.1 — Onboarding & Instructions
**As a** first-time user,
**I want** clear instructions on how to use the app,
**So that** I can start placing electrodes effectively right away.

**Acceptance Criteria:**
- First launch shows a brief tutorial overlay
- Instructions explain: point rear camera at patient's head, select montage, follow overlay
- Can be dismissed and re-accessed from settings
- Includes visual examples of correct phone positioning

---

### US-9.2 — Screenshot Capture with Privacy
**As an** EEG technician,
**I want** to capture screenshots of the electrode overlay for documentation,
**So that** I can verify and record electrode placement.

**Acceptance Criteria:**
- Screenshot button in the UI captures the current view
- Privacy band is always included in screenshots
- Screenshots saved to photo library (with permission)
- Optional: include timestamp and montage name in the screenshot

---

### US-9.3 — Electrode Placement Verification
**As an** EEG technician,
**I want** the app to indicate when an electrode appears correctly placed,
**So that** I get real-time feedback during the setup process.

**Acceptance Criteria:**
- Technician can mark individual electrodes as "placed"
- Placed electrodes change color (e.g., green checkmark)
- Progress indicator shows how many electrodes remain
- Optional: visual guide showing distance from ideal position

---

### US-9.4 — Dark Mode Support
**As a** user,
**I want** the app to support dark mode,
**So that** the UI is comfortable in different lighting conditions.

**Acceptance Criteria:**
- App respects system dark/light mode setting
- UI elements (buttons, panels, text) adapt to current mode
- Camera view and electrode overlay are unaffected by mode changes

---

## Epic 10: Performance & Reliability

### US-10.1 — Frame Rate Optimization
**As a** developer,
**I want** the app to maintain 30+ FPS during active tracking,
**So that** the electrode overlay feels responsive and real-time.

**Acceptance Criteria:**
- Face detection + electrode projection completes within 33ms per frame
- No visible lag between head movement and electrode position update
- Memory usage stays under 200MB during active tracking
- Battery consumption is reasonable for 30+ minute sessions

**Technical Notes:**
- Run Vision requests on background queue
- Cache face detection results between frames when head is stationary
- Use Metal for any custom rendering
- Profile with Instruments (Time Profiler, GPU, Energy)

---

### US-10.2 — Error Handling & Recovery
**As an** EEG technician,
**I want** the app to handle errors gracefully,
**So that** I can continue working even when issues occur.

**Acceptance Criteria:**
- Camera permission denied: show clear instructions to enable in Settings
- Face lost: show "No face detected" with guidance to reposition
- AR session interrupted: automatically resume when app returns to foreground
- Low memory: gracefully reduce processing (skip frames) rather than crashing

---

## Technology Stack Summary

| Component | Web Version (Current) | iOS ARKit Version |
|-----------|----------------------|-------------------|
| Face Detection | MediaPipe FaceLandmarker | Vision (VNDetectFaceLandmarks) |
| Head Pose | MediaPipe transform matrix | Vision + solvePnP or Core ML |
| AR Framework | None (2D canvas overlay) | ARKit + RealityKit |
| 3D Rendering | Canvas 2D projection | RealityKit / SceneKit |
| Camera | getUserMedia (rear) | ARWorldTrackingConfiguration |
| AI/ML | MediaPipe (TFLite) | Core ML + Neural Engine |
| Depth Sensing | None | LiDAR (Pro models) |
| UI Framework | React + TypeScript | SwiftUI |
| Build Tool | Vite | Xcode |

---

## Development Prerequisites

- **Hardware**: Mac (Apple Silicon recommended), iPhone XS+ for testing
- **Software**: macOS 13+, Xcode 15+, iOS 16+ SDK
- **Accounts**: Apple Developer Program ($99/year)
- **Cannot be built on Windows** — Xcode is macOS-only
