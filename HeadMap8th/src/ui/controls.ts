/**
 * UI Controls for HeadMap 8th Wall
 *
 * Creates the overlay HUD: montage selector, tracking badge, measurements,
 * privacy-band toggle, and debug-log toggle.
 * Pure DOM manipulation — no framework dependency.
 */

import { type MontageName } from '../data/electrodes3d';
import { setMontage, getMontage, getIPD, setPrivacyBand } from '../pipelines/electrodeOverlayPipeline';

const MONTAGES: MontageName[] = ['10-20', '10-10', 'PSG'];

let trackingBadge: HTMLElement | null = null;
let ipdDisplay: HTMLElement | null = null;
let debugVisible = true;  // start visible so we can see init logs

export function createUI() {
  const container = document.createElement('div');
  container.id = 'headmap-ui';
  container.innerHTML = `
    <style>
      #headmap-ui {
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        pointer-events: none;
        z-index: 100;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }
      .hm-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        padding: 12px 16px;
        pointer-events: none;
      }
      .hm-header h1 {
        margin: 0;
        font-size: 20px;
        color: #fff;
        text-shadow: 0 1px 4px rgba(0,0,0,0.7);
      }
      .hm-header .subtitle {
        font-size: 11px;
        color: #8af;
        text-shadow: 0 1px 3px rgba(0,0,0,0.7);
      }
      .hm-badge {
        background: rgba(0,200,200,0.2);
        border: 1px solid rgba(0,200,200,0.5);
        color: #4ECDC4;
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: 600;
        text-shadow: 0 1px 3px rgba(0,0,0,0.5);
      }
      .hm-tracking {
        position: fixed;
        top: 70px;
        left: 50%;
        transform: translateX(-50%);
        padding: 6px 16px;
        border-radius: 16px;
        font-size: 13px;
        font-weight: 600;
        text-shadow: 0 1px 2px rgba(0,0,0,0.5);
        transition: all 0.3s;
      }
      .hm-tracking.active {
        background: rgba(76,205,196,0.3);
        color: #4ECDC4;
        border: 1px solid rgba(76,205,196,0.5);
      }
      .hm-tracking.inactive {
        background: rgba(255,100,100,0.3);
        color: #FF6B6B;
        border: 1px solid rgba(255,100,100,0.5);
      }

      /* ---- Toolbar (right side, vertically stacked) ---- */
      .hm-toolbar {
        position: fixed;
        top: 12px;
        right: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        pointer-events: auto;
        z-index: 110;
      }
      .hm-tool-btn {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: 1px solid rgba(255,255,255,0.25);
        background: rgba(10,15,30,0.7);
        backdrop-filter: blur(8px);
        color: #aab;
        font-size: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.2s;
        -webkit-tap-highlight-color: transparent;
      }
      .hm-tool-btn:active { transform: scale(0.9); }
      .hm-tool-btn.on {
        background: rgba(78,205,196,0.3);
        border-color: #4ECDC4;
        color: #4ECDC4;
      }

      /* ---- Bottom panel ---- */
      .hm-bottom {
        position: fixed;
        bottom: 0; left: 0; right: 0;
        background: rgba(10,15,30,0.85);
        backdrop-filter: blur(10px);
        padding: 12px 16px 24px;
        pointer-events: auto;
      }
      .hm-section-label {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 1px;
        color: #889;
        margin-bottom: 8px;
      }
      .hm-montage-row {
        display: flex;
        gap: 8px;
        margin-bottom: 12px;
      }
      .hm-montage-btn {
        flex: 1;
        padding: 10px;
        border: 1px solid rgba(78,205,196,0.3);
        border-radius: 8px;
        background: rgba(78,205,196,0.08);
        color: #aab;
        font-size: 14px;
        font-weight: 600;
        text-align: center;
        cursor: pointer;
        transition: all 0.2s;
      }
      .hm-montage-btn:active,
      .hm-montage-btn.active {
        background: rgba(78,205,196,0.3);
        border-color: #4ECDC4;
        color: #4ECDC4;
      }
      .hm-measurements {
        display: flex;
        gap: 16px;
      }
      .hm-measure-item {
        flex: 1;
        text-align: center;
      }
      .hm-measure-label {
        font-size: 10px;
        color: #889;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .hm-measure-value {
        font-size: 16px;
        font-weight: 700;
        color: #4ECDC4;
        margin-top: 2px;
      }
      .hm-measure-value.empty { color: #556; }
    </style>

    <div class="hm-header">
      <div>
        <h1>HeadMap AR</h1>
        <div class="subtitle">EEG Electrode Placement Guide</div>
      </div>
    </div>

    <!-- Floating toolbar buttons (top-right) -->
    <div class="hm-toolbar">
      <button class="hm-tool-btn on" id="hm-btn-privacy" title="Privacy Band">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="1" y1="12" x2="23" y2="12"/>
          <circle cx="12" cy="12" r="3"/>
          <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" stroke-width="1.5"/>
        </svg>
      </button>
      <button class="hm-tool-btn on" id="hm-btn-debug" title="Debug Log">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M12 2a8 8 0 0 0-8 8c0 3 1 5 3 7l1 5h8l1-5c2-2 3-4 3-7a8 8 0 0 0-8-8z"/>
          <line x1="8" y1="10" x2="16" y2="10"/>
          <line x1="8" y1="14" x2="16" y2="14"/>
        </svg>
      </button>
      <button class="hm-tool-btn" id="hm-btn-copylog" title="Copy Log">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2"/>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
        </svg>
      </button>
    </div>

    <div class="hm-tracking inactive" id="hm-tracking">
      No face detected
    </div>

    <div class="hm-bottom">
      <div class="hm-section-label">Montage System</div>
      <div class="hm-montage-row" id="hm-montage-row"></div>
      <div class="hm-measurements">
        <div class="hm-measure-item">
          <div class="hm-measure-label">IPD</div>
          <div class="hm-measure-value empty" id="hm-ipd">&mdash;</div>
        </div>
        <div class="hm-measure-item">
          <div class="hm-measure-label">Head Radius</div>
          <div class="hm-measure-value empty" id="hm-radius">&mdash;</div>
        </div>
        <div class="hm-measure-item">
          <div class="hm-measure-label">Montage</div>
          <div class="hm-measure-value" id="hm-montage-name">10-20</div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(container);

  // ---- Montage buttons ----
  const row = document.getElementById('hm-montage-row')!;
  MONTAGES.forEach((m) => {
    const btn = document.createElement('button');
    btn.className = `hm-montage-btn ${m === getMontage() ? 'active' : ''}`;
    btn.textContent = m;
    btn.addEventListener('click', () => {
      setMontage(m);
      row.querySelectorAll('.hm-montage-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('hm-montage-name')!.textContent = m;
    });
    row.appendChild(btn);
  });

  // ---- Privacy band toggle ----
  let privacyOn = true;
  const privacyBtn = document.getElementById('hm-btn-privacy')!;
  privacyBtn.addEventListener('click', () => {
    privacyOn = !privacyOn;
    privacyBtn.classList.toggle('on', privacyOn);
    setPrivacyBand(privacyOn);
  });

  // ---- Debug log toggle ----
  const debugBtn = document.getElementById('hm-btn-debug')!;
  debugBtn.addEventListener('click', () => {
    debugVisible = !debugVisible;
    debugBtn.classList.toggle('on', debugVisible);
    const dbgEl = document.getElementById('hm-debug');
    if (dbgEl) {
      dbgEl.style.display = debugVisible ? 'block' : 'none';
    }
  });

  // ---- Copy log button ----
  const copyBtn = document.getElementById('hm-btn-copylog')!;
  copyBtn.addEventListener('click', () => {
    const dbgEl = document.getElementById('hm-debug');
    if (!dbgEl) return;
    const text = dbgEl.innerText || dbgEl.textContent || '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        copyBtn.classList.add('on');
        setTimeout(() => copyBtn.classList.remove('on'), 1500);
      }).catch(() => {
        // Fallback: select all text in the debug div
        fallbackSelect(dbgEl);
      });
    } else {
      fallbackSelect(dbgEl);
    }
  });

  function fallbackSelect(el: HTMLElement) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  trackingBadge = document.getElementById('hm-tracking');
  ipdDisplay = document.getElementById('hm-ipd');
}

/** Returns whether the debug overlay should be visible (used by showDebug in main.ts) */
export function isDebugVisible(): boolean {
  return debugVisible;
}

export function updateTrackingStatus(isTracking: boolean) {
  if (!trackingBadge) return;
  trackingBadge.className = `hm-tracking ${isTracking ? 'active' : 'inactive'}`;
  trackingBadge.textContent = isTracking ? 'Tracking' : 'No face detected';
}

export function updateMeasurements() {
  const ipd = getIPD();
  if (ipdDisplay && ipd) {
    ipdDisplay.textContent = `${ipd.toFixed(1)} mm`;
    ipdDisplay.classList.remove('empty');
    // Also update head radius
    const radiusEl = document.getElementById('hm-radius');
    if (radiusEl) {
      const headRadius = (ipd / 10) * 1.5; // mm to cm, scaled
      radiusEl.textContent = `${headRadius.toFixed(1)} cm`;
      radiusEl.classList.remove('empty');
    }
  }
}
