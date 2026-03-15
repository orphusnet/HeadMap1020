/**
 * 8th Wall Pipeline Module: Electrode Overlay
 *
 * The listener callback receives a wrapper {name, detail}.
 * The inner `detail` contains:
 *   - transform: {position: {x,y,z}, rotation: {x,y,z,w}, scale: number}
 *   - attachmentPoints: 29 named landmarks with {position: {x,y,z}}
 *   - vertices: Float32Array(478)
 *
 * We use transform.position/rotation for headGroup pose (camera-space coords)
 * and IPD for head radius.  Attachment points drive the privacy band.
 *
 * The privacy band lives in SCENE space (not headGroup) so it can track
 * the raw camera-space eye positions directly — no coordinate transforms.
 */

import * as THREE from 'three';
import {
  getElectrodes3D,
  sphericalToCartesian,
  REGION_COLORS,
  type MontageName,
} from '../data/electrodes3d';

// ---- Config ----
const DOT_RATIO = 0.04;
const LABEL_RATIO = 0.09;
const VISIBILITY_THRESHOLD = -0.15;
const PRIVACY_BAND_OPACITY = 0.85;
const DEFAULT_HEAD_RADIUS = 0.095; // 9.5 cm

// ---- State ----
let currentMontage: MontageName = '10-20';
let headGroup: THREE.Group | null = null;
let privacyBandMesh: THREE.Mesh | null = null;
let privacyBandEnabled = true;
let electrodeObjects: Map<string, { dot: THREE.Mesh; label: THREE.Sprite }> = new Map();
let scene: THREE.Scene | null = null;
let camera: THREE.Camera | null = null;
let ipdMm: number | null = null;
let headRadius = DEFAULT_HEAD_RADIUS;
let faceActive = false;
let logCount = 0;

// Shared geometry
let sharedDotGeo: THREE.SphereGeometry | null = null;

// ---- Public API ----

export function setMontage(montage: MontageName) {
  currentMontage = montage;
  rebuildElectrodes();
}
export function getMontage(): MontageName {
  return currentMontage;
}
export function getIPD(): number | null {
  return ipdMm;
}
export function setPrivacyBand(enabled: boolean) {
  privacyBandEnabled = enabled;
  if (privacyBandMesh) privacyBandMesh.visible = enabled && faceActive;
}

// ---- Debug ----

function dbg(msg: string, isError = false) {
  console.log('[EO]', msg);
  const el = document.getElementById('hm-debug');
  if (!el) return;
  const line = document.createElement('div');
  line.textContent = `${new Date().toLocaleTimeString()} [EO] ${msg}`;
  line.style.color = isError ? '#f55' : '#0ff';
  el.appendChild(line);
  el.scrollTop = el.scrollHeight;
}

// ---- Event detail unwrapping ----

function unwrap(raw: any): any {
  if (raw && typeof raw.detail === 'object' && raw.detail !== null && raw.name) {
    return raw.detail;
  }
  return raw;
}

// ---- Head radius (IPD-based only) ----

function getHeadRadius(): number {
  if (ipdMm && ipdMm > 30 && ipdMm < 120) {
    return (ipdMm / 1000) * 1.5;
  }
  return DEFAULT_HEAD_RADIUS;
}

// ---- Apply head pose from transform ----

function applyPose(inner: any): boolean {
  if (!headGroup) return false;

  const t = inner?.transform;
  if (t?.position && typeof t.position.x === 'number') {
    headGroup.position.set(t.position.x, t.position.y, t.position.z);

    if (t.rotation) {
      if (t.rotation.w !== undefined) {
        // Quaternion {x, y, z, w}
        headGroup.quaternion.set(t.rotation.x, t.rotation.y, t.rotation.z, t.rotation.w);
      } else {
        // Euler angles
        headGroup.rotation.set(t.rotation.x, t.rotation.y, t.rotation.z);
      }
    }

    headGroup.visible = true;
    return true;
  }

  // Fallback: compute centre from APs
  const center = computeCenterFromAPs(inner);
  if (center) {
    headGroup.position.copy(center);
    headGroup.visible = true;
    return true;
  }

  return false;
}

/** Compute face centre from attachment points (fallback when no transform). */
function computeCenterFromAPs(inner: any): THREE.Vector3 | null {
  const ap = inner?.attachmentPoints;
  if (!ap) return null;

  const getPos = (...names: string[]): THREE.Vector3 | null => {
    for (const n of names) {
      const pt = ap[n]?.position;
      if (pt && typeof pt.x === 'number') return new THREE.Vector3(pt.x, pt.y, pt.z);
    }
    return null;
  };

  const nose = getPos('noseBridge', 'noseTip');
  const forehead = getPos('forehead');

  if (nose && forehead) return nose.clone().lerp(forehead, 0.35);
  if (nose) return nose.clone();

  const le = getPos('leftEye');
  const re = getPos('rightEye');
  if (le && re) return le.clone().lerp(re, 0.5);

  // Centroid of all APs
  const pts: THREE.Vector3[] = [];
  for (const name of Object.keys(ap)) {
    const pt = ap[name]?.position;
    if (pt && typeof pt.x === 'number') pts.push(new THREE.Vector3(pt.x, pt.y, pt.z));
  }
  if (pts.length === 0) return null;
  return pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
}

// ---- Privacy band — child of headGroup, billboarded toward camera ----
// AP coordinates are in face-mesh-model space (NOT camera-space meters),
// so we cannot use them for 3D distances.  Instead we place the band at
// a fixed local offset derived from the known headRadius (from IPD).

function updatePrivacyBand() {
  if (!privacyBandMesh || !headGroup) return;
  if (!privacyBandEnabled || !faceActive) {
    privacyBandMesh.visible = false;
    return;
  }

  const r = headRadius;
  // Eyes are slightly above head centre, at the front surface
  privacyBandMesh.position.set(0, r * 0.15, r * 0.98);
  privacyBandMesh.scale.set(r * 1.4, r * 0.2, 1);
  privacyBandMesh.visible = true;
}

/** Billboard the privacy band toward the camera (called every frame). */
function billboardPrivacyBand() {
  if (!privacyBandMesh || !privacyBandMesh.visible || !camera) return;
  const camPos = new THREE.Vector3();
  camera.getWorldPosition(camPos);
  privacyBandMesh.lookAt(camPos);
}

// ---- Geometry ----

function getSharedDotGeo(): THREE.SphereGeometry {
  if (!sharedDotGeo) sharedDotGeo = new THREE.SphereGeometry(1, 8, 6);
  return sharedDotGeo;
}

function createElectrodeDot(color: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(getSharedDotGeo(), mat);
  mesh.renderOrder = 10;
  return mesh;
}

function createLabel(text: string, color: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  const tw = Math.min(ctx.measureText(text).width + 12, 128);
  ctx.fillRect((128 - tw) / 2, 8, tw, 28);
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 22);
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: false, depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 11;
  return sprite;
}

function createPrivacyBand(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000, transparent: true, opacity: PRIVACY_BAND_OPACITY,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 9;
  return mesh;
}

// ---- Build electrodes ----

function rebuildElectrodes() {
  if (!headGroup) return;
  electrodeObjects.forEach(({ dot, label }) => {
    headGroup!.remove(dot);
    headGroup!.remove(label);
    (dot.material as THREE.MeshBasicMaterial).dispose();
    (label.material as THREE.SpriteMaterial).map?.dispose();
    (label.material as THREE.SpriteMaterial).dispose();
  });
  electrodeObjects.clear();

  const r = headRadius;
  const electrodes = getElectrodes3D(currentMontage);
  const dotR = r * DOT_RATIO;
  const labelS = r * LABEL_RATIO;

  electrodes.forEach((elec) => {
    const [lx, ly, lz] = sphericalToCartesian(elec.theta, elec.phi);
    const dir = new THREE.Vector3(lx, ly, lz).normalize();
    const color = REGION_COLORS[elec.region];

    const dot = createElectrodeDot(color);
    dot.position.set(lx * r, ly * r, lz * r);
    dot.scale.setScalar(dotR);
    dot.userData = { localDir: dir };

    const label = createLabel(elec.label, color);
    label.position.copy(dot.position).addScaledVector(dir, dotR * 3);
    label.scale.set(labelS * 3, labelS * 1.5, 1);
    label.userData = { localDir: dir };

    headGroup!.add(dot);
    headGroup!.add(label);
    electrodeObjects.set(elec.id, { dot, label });
  });

  dbg(`Built ${electrodes.length} electrodes (${currentMontage}) R=${(r * 100).toFixed(1)}cm`);
}

// ---- Visibility culling ----

function updateVisibility() {
  if (!camera || !headGroup) return;
  const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const headQuat = new THREE.Quaternion();
  headGroup.getWorldQuaternion(headQuat);

  electrodeObjects.forEach(({ dot, label }) => {
    const localDir = dot.userData.localDir as THREE.Vector3;
    const worldDir = localDir.clone().applyQuaternion(headQuat);
    const vis = worldDir.dot(camDir);
    const show = vis >= VISIBILITY_THRESHOLD;
    dot.visible = show;
    label.visible = show;
    if (show) {
      const a = THREE.MathUtils.clamp(
        THREE.MathUtils.mapLinear(vis, VISIBILITY_THRESHOLD, 0.5, 0.3, 1.0), 0.3, 1.0);
      (dot.material as THREE.MeshBasicMaterial).opacity = a;
      (label.material as THREE.SpriteMaterial).opacity = a;
    }
  });
}

// ---- Pipeline Module ----

export function electrodeOverlayPipelineModule(): XR8PipelineModule {
  return {
    name: 'electrode-overlay',

    onStart: () => {
      try {
        const { scene: s, camera: c } = XR8.Threejs.xrScene();
        scene = s;
        camera = c;
        dbg('xrScene acquired');
      } catch (e) {
        dbg(`xrScene failed: ${e}`, true);
        return;
      }

      headGroup = new THREE.Group();
      headGroup.visible = false;
      headGroup.name = 'electrode-headgroup';
      scene!.add(headGroup);

      privacyBandMesh = createPrivacyBand();
      headGroup.add(privacyBandMesh);

      rebuildElectrodes();
      dbg('Init complete');
    },

    onRender: () => {
      if (!headGroup || !camera || !faceActive) return;
      updateVisibility();
      billboardPrivacyBand();
    },

    listeners: [
      {
        event: 'facecontroller.facefound',
        process: (raw: any) => {
          const inner = unwrap(raw);
          faceActive = true;
          logCount = 0;

          // Log available APs once
          const ap = inner?.attachmentPoints;
          if (ap) {
            dbg(`Face found — ${Object.keys(ap).length} APs`);
          } else {
            dbg('Face found — NO APs!', true);
          }

          // Log transform structure
          const t = inner?.transform;
          if (t) {
            const p = t.position;
            const r = t.rotation;
            dbg(`Transform pos=(${p?.x?.toFixed(3)},${p?.y?.toFixed(3)},${p?.z?.toFixed(3)})`);
            if (r?.w !== undefined) {
              dbg(`Transform rot quat=(${r.x?.toFixed(3)},${r.y?.toFixed(3)},${r.z?.toFixed(3)},${r.w?.toFixed(3)})`);
            } else if (r) {
              dbg(`Transform rot euler=(${r.x?.toFixed(3)},${r.y?.toFixed(3)},${r.z?.toFixed(3)})`);
            }
          }

          applyPose(inner);
          updatePrivacyBand();
        },
      },
      {
        event: 'facecontroller.faceupdated',
        process: (raw: any) => {
          const inner = unwrap(raw);
          if (!faceActive || !headGroup) return;

          // Log first few updates to verify data flow
          if (logCount < 3) {
            logCount++;
            const hasAPs = !!inner?.attachmentPoints;
            const hasTransform = !!inner?.transform;
            const t = inner?.transform;
            if (t?.position) {
              const p = t.position;
              dbg(`Update[${logCount}] pos=(${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}) APs=${hasAPs} T=${hasTransform}`);
            } else {
              dbg(`Update[${logCount}] APs=${hasAPs} T=${hasTransform}`);
            }
          }

          applyPose(inner);
          updatePrivacyBand();
        },
      },
      {
        event: 'facecontroller.facelost',
        process: () => {
          faceActive = false;
          if (headGroup) headGroup.visible = false;
          dbg('Face lost');
        },
      },
      {
        event: 'facecontroller.faceloading',
        process: (raw: any) => {
          const inner = unwrap(raw);
          dbg(`faceloading: maxDet=${inner?.maxDetections} pts=${inner?.pointsPerDetection}`);
        },
      },
      {
        event: 'facecontroller.interpupillarydistance',
        process: (raw: any) => {
          const inner = unwrap(raw);
          const ipd = inner?.interpupillaryDistance ?? inner?.ipd;
          if (ipd != null && typeof ipd === 'number' && ipd > 20 && ipd < 120) {
            ipdMm = ipd;
            const newR = getHeadRadius();
            if (Math.abs(newR - headRadius) > 0.002) {
              headRadius = newR;
              rebuildElectrodes();
              dbg(`IPD ${ipd.toFixed(1)}mm → R=${(headRadius * 100).toFixed(1)}cm`);
            }
          }
        },
      },
    ],
  };
}
