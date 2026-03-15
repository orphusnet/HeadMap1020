# HeadMap AR — 8th Wall Version
## Epics & User Stories

> Platform: Web (cross-device, cross-browser)
> Stack: 8th Wall XR Engine + Three.js + TypeScript + Vite
> Face Tracking: XR8.FaceController (face mesh, attachment points, head pose)
> Deployment: Self-hosted (8th Wall open-source, MIT + engine binary license)

---

## Epic 1: Project Setup & 8th Wall Integration

### US-1.1 — Project Scaffold
**As a** developer,
**I want** a Vite + TypeScript project with 8th Wall XR engine integrated,
**So that** I have a modern build system with the AR engine ready to use.

**Acceptance Criteria:**
- Vite project with TypeScript, Three.js, and HTTPS (for camera access)
- 8th Wall XR engine loaded as self-hosted scripts (`xr.js`, `xrextras.js`)
- TypeScript type declarations for XR8 global API
- Project builds and serves without errors
- Canvas element configured for full-window AR rendering

**Technical Notes:**
- 8th Wall engine is a binary (not npm-installable), loaded via `<script>` tag
- `data-preload-chunks="face"` on script tag preloads face tracking models
- HTTPS required for camera access on mobile (use `@vitejs/plugin-basic-ssl`)
- XR8 exposes global `XR8` and `XRExtras` objects

---

### US-1.2 — XR Pipeline Initialization
**As a** developer,
**I want** the 8th Wall pipeline modules properly configured and running,
**So that** the camera feed, Three.js scene, and face tracking all work together.

**Acceptance Criteria:**
- Pipeline modules registered in correct order:
  1. `XR8.GlTextureRenderer.pipelineModule()` — camera feed rendering
  2. `XR8.Threejs.pipelineModule()` — Three.js scene management
  3. `XR8.FaceController.pipelineModule()` — face detection and tracking
  4. Custom electrode overlay module
  5. `XRExtras.*` — loading, error handling, full-window canvas
- `XR8.run({ canvas })` starts the AR session
- FaceController configured with: `meshGeometry: ['face', 'eyes', 'mouth']`, `enableEars: true`
- Graceful handling of XR8 load failures (timeout, unsupported browser)

---

## Epic 2: Face Detection & Head Pose

### US-2.1 — Face Tracking via FaceController
**As an** EEG technician,
**I want** the app to detect and track the patient's face in real-time,
**So that** I can see electrode positions overlaid on the head.

**Acceptance Criteria:**
- Face detected via `facecontroller.facefound` event
- Continuous updates via `facecontroller.faceupdated` event
- Face lost handled via `facecontroller.facelost` event
- "Tracking" / "No face detected" badge updates in real-time
- Face transform (position, quaternion, scale) accurately tracks head pose

**Technical Notes:**
- XR8 FaceController provides:
  - `transform.position` — 3D head position in world space
  - `transform.rotation` — quaternion orientation (yaw/pitch/roll)
  - `transform.scale` — scale factor
  - `vertices` — face mesh vertex positions
  - `normals` — face mesh surface normals
  - `attachmentPoints` — named facial landmarks (eyes, nose, ears, etc.)
- All data arrives in the pipeline event detail object
- Face tracking uses the FRONT camera (8th Wall FaceController limitation)

---

### US-2.2 — Interpupillary Distance Measurement
**As a** developer,
**I want** to use XR8's built-in IPD measurement for real-world scaling,
**So that** electrode positions are correctly sized for each patient's head.

**Acceptance Criteria:**
- IPD received via `facecontroller.interpupillarydistance` event
- IPD displayed in the measurements panel (in millimeters)
- Head radius calculated from IPD (IPD ~63mm → head radius ~95mm)
- Electrode sphere positions scale to match the estimated head radius

**Technical Notes:**
- 8th Wall measures IPD in millimeters automatically
- Head radius ≈ IPD × 1.5 (validated against anthropometric data)
- IPD fires once when first detected for a face, updates if face is re-detected

---

## Epic 3: ACNS-Standard Electrode Positioning

### US-3.1 — 10-20 System Spherical Coordinates
**As an** EEG technician,
**I want** electrode positions to follow ACNS guidelines,
**So that** the overlay matches clinical standards.

**Acceptance Criteria:**
- All 21 standard 10-20 positions defined in spherical coordinates (theta, phi)
- Coordinates match ACNS Guideline 2, validated against EEGLAB standards
- Spherical-to-Cartesian conversion: +X=right, +Y=up(vertex), +Z=forward(nasion)

**Key Positions (theta°, phi°):**
- Midline: Fz(45,0), Cz(0,0), Pz(45,180)
- Circumferential (equator, 90°): Fp1(90,342), Fp2(90,18), F7(90,306), F8(90,54), T3(90,270), T4(90,90), T5(90,234), T6(90,126), O1(90,198), O2(90,162)
- Inner ring: F3(58,321), F4(58,39), C3(46,270), C4(46,90), P3(58,219), P4(58,141)
- Reference: A1(100,270), A2(100,90)

---

### US-3.2 — 10-10 Extended System
**As an** EEG technician,
**I want** 10-10 extended electrode positions available,
**So that** I can use the app for high-density EEG setups.

**Acceptance Criteria:**
- ~44 additional positions between 10-20 sites
- Includes: AF, F-intermediate, FC, FT, C-intermediate, CP, TP, P-intermediate, PO, Oz, Iz, Nz

---

### US-3.3 — PSG Montage
**As a** sleep technologist,
**I want** PSG electrode positions,
**So that** I can set up polysomnography studies.

**Acceptance Criteria:**
- 13 PSG electrodes: F3/F4, C3/C4, O1/O2, M1/M2, E1/E2, Chin EMG1/EMG2, Fpz(Gnd)

---

### US-3.4 — Montage Selector
**As an** EEG technician,
**I want** to switch between 10-20, 10-10, and PSG montages,
**So that** I see the appropriate electrode set.

**Acceptance Criteria:**
- Three buttons with visual active state
- Instant electrode rebuild on selection change

---

## Epic 4: 3D Electrode Overlay (Three.js)

### US-4.1 — Electrode Rendering as 3D Spheres
**As a** developer,
**I want** electrodes rendered as Three.js spheres in AR space,
**So that** they appear to exist physically on the patient's head.

**Acceptance Criteria:**
- Each electrode is a `THREE.SphereGeometry` mesh (4mm radius)
- Electrode color matches region (frontal=red, central=teal, etc.)
- Electrodes are children of a `THREE.Group` positioned at head center
- Group transform updated each frame from XR8's face transform
- Proper 3D perspective — closer electrodes appear larger naturally

**Technical Notes:**
- `THREE.Group` anchored to `detail.transform.position` and `detail.transform.rotation`
- Electrode local positions: `sphericalToCartesian(theta, phi) * headRadius`
- Group scale from `detail.transform.scale`

---

### US-4.2 — Electrode Labels (Sprite Text)
**As an** EEG technician,
**I want** each electrode to show its label (Fz, C3, etc.),
**So that** I can identify positions at a glance.

**Acceptance Criteria:**
- Labels rendered as `THREE.Sprite` with `CanvasTexture`
- Labels are always camera-facing (billboard behavior, built into Sprites)
- Dark background with colored text matching region
- Labels positioned slightly above the electrode dot

---

### US-4.3 — Visibility Culling (Back-Face Hiding)
**As an** EEG technician,
**I want** electrodes on the far side of the head to be hidden,
**So that** only relevant positions for the current viewing angle are shown.

**Acceptance Criteria:**
- Each electrode's surface normal (direction from center) compared to camera direction
- Visibility = dot product of world-space normal and camera forward vector
- Electrodes with visibility < -0.15 are hidden
- Electrodes near the edge fade out (opacity 0.3–1.0 based on visibility)
- Frontal view shows frontal electrodes; lateral view shows lateral; etc.

**Technical Notes:**
- Surface normal in head-local coords = normalized(electrode_position)
- Transform to world space using `headGroup.getWorldQuaternion()`
- Camera forward = `(0,0,-1).applyQuaternion(camera.quaternion)`
- This is the critical improvement over the original web version

---

## Epic 5: Patient Privacy Protection

### US-5.1 — Privacy Band Over Eyes
**As a** healthcare provider,
**I want** a black band automatically drawn over the patient's eyes,
**So that** patient identity is protected.

**Acceptance Criteria:**
- `THREE.PlaneGeometry` mesh positioned at eye midpoint
- Width scales with inter-eye distance from attachment points
- Black material with 85% opacity, double-sided
- Updates position/scale each frame with face tracking
- Band renders in front of face mesh but behind electrode markers

**Technical Notes:**
- Use `detail.attachmentPoints.leftEye` and `rightEye` positions
- Band positioned at midpoint, Z offset +0.01 to float in front
- Scale X based on euclidean distance between eye positions × 12

---

## Epic 6: Measurements & HUD

### US-6.1 — Real-Time Measurement Display
**As an** EEG technician,
**I want** to see IPD and estimated head radius,
**So that** I can verify the app's calibration.

**Acceptance Criteria:**
- IPD displayed in millimeters (from `interpupillarydistance` event)
- Head radius displayed in centimeters (derived from IPD × 1.5)
- Current montage name displayed
- Values update in real-time
- Dash shown when no measurement available

---

### US-6.2 — UI Overlay
**As a** user,
**I want** a clean, non-intrusive HUD over the camera view,
**So that** I can interact with the app while seeing the AR overlay.

**Acceptance Criteria:**
- Header: app name, subtitle, tech badge
- Tracking badge: green "Tracking" or red "No face detected"
- Bottom panel: montage selector buttons, measurement values
- Transparent/blurred background, pointer-events only on interactive elements
- Works in portrait and landscape

---

## Epic 7: Deployment & Distribution

### US-7.1 — Self-Hosted Build
**As a** developer,
**I want** the app to be fully self-hosted with no external service dependency,
**So that** it works independently of the 8th Wall hosted platform.

**Acceptance Criteria:**
- XR engine binary included in project (`public/xr/xr.js`)
- XRExtras included (`public/xr/xrextras.js`)
- Face tracking chunk files bundled locally
- No calls to 8th Wall cloud services
- Deployable to any static hosting (Vercel, Netlify, S3, etc.)

---

### US-7.2 — HTTPS for Camera Access
**As a** user on mobile,
**I want** the app served over HTTPS,
**So that** the browser allows camera access.

**Acceptance Criteria:**
- Development server uses self-signed SSL (via `@vitejs/plugin-basic-ssl`)
- Production build deployable to HTTPS hosting
- Camera permission prompt appears on first visit

---

## Architecture Overview

```
HeadMap8th/
├── index.html                          # Entry HTML with XR8 script tags
├── public/
│   └── xr/                             # 8th Wall engine binary (self-hosted)
│       ├── xr.js                       # XR8 engine
│       ├── xrextras.js                 # UI helpers
│       └── (face chunk files)          # Face tracking model data
├── src/
│   ├── main.ts                         # Pipeline setup + XR8.run()
│   ├── types/
│   │   └── xr8.d.ts                    # TypeScript declarations for XR8 globals
│   ├── pipelines/
│   │   └── electrodeOverlayPipeline.ts # Custom pipeline: electrode rendering
│   ├── data/
│   │   └── electrodes3d.ts             # ACNS electrode coordinates (shared)
│   └── ui/
│       └── controls.ts                 # DOM-based HUD overlay
├── package.json
├── tsconfig.json
└── vite.config.ts                      # Vite + HTTPS
```

## 8th Wall vs MediaPipe Comparison

| Aspect | HeadMapWeb (MediaPipe) | HeadMap8th (8th Wall) |
|--------|----------------------|----------------------|
| Face Detection | MediaPipe FaceLandmarker | XR8.FaceController |
| Head Pose | 4x4 transform matrix | Quaternion + position |
| Rendering | Canvas 2D drawing | Three.js 3D spheres |
| Camera | Rear (environment) | Front (face tracking requirement) |
| Privacy Band | Canvas 2D rectangles | THREE.Plane mesh |
| Electrode Culling | Manual dot product | Three.js world-space dot product |
| IPD | Not available | Built-in measurement (mm) |
| Real-World Scale | Estimated from landmarks | IPD-calibrated |
| Deployment | Vite dev server | Self-hosted static files |
| Dependencies | npm packages | Engine binary + npm |

## Important Limitation

**8th Wall FaceController uses the FRONT (selfie) camera.** This differs from the
HeadMapWeb version which uses the rear camera. For the "EEG tech pointing phone at
patient" use case, one of these workarounds is needed:

1. **Patient faces the screen** — tech holds phone with screen toward patient
2. **Mirror mount** — phone mounted with screen facing tech, camera at patient
3. **Future**: Combine `ARWorldTrackingConfiguration` (rear cam) with custom face
   detection (e.g., MediaPipe) — hybrid approach
