import { useState } from 'react';
import type { CalibrationParams } from '../utils/calibration';
import {
  DEFAULT_CALIBRATION,
  captureFrame,
  calibrateWithClaude,
  loadApiKey,
  saveApiKey,
} from '../utils/calibration';

interface Props {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  currentCalibration: CalibrationParams | null;
  onAccept: (params: CalibrationParams) => void;
  onReset: () => void;
  onClose: () => void;
}

type ModalState = 'idle' | 'analyzing' | 'done' | 'error';

export default function CalibrationModal({
  videoRef,
  currentCalibration,
  onAccept,
  onReset,
  onClose,
}: Props) {
  const [state, setState] = useState<ModalState>('idle');
  const [apiKey, setApiKey] = useState(loadApiKey);
  const [result, setResult] = useState<CalibrationParams | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  async function handleCalibrate() {
    if (!videoRef.current || !apiKey.trim()) return;

    saveApiKey(apiKey);

    // Capture frame
    const base64 = captureFrame(videoRef.current);
    setPreviewSrc(`data:image/jpeg;base64,${base64}`);

    setState('analyzing');

    const res = await calibrateWithClaude(base64, apiKey);

    if (res.ok) {
      setResult(res.params);
      setState('done');
    } else {
      setErrorMsg(res.error.message);
      setState('error');
    }
  }

  function handleAccept() {
    if (result) onAccept(result);
  }

  function handleRetry() {
    setResult(null);
    setErrorMsg('');
    setPreviewSrc(null);
    setState('idle');
  }

  return (
    <div className="cal-overlay" onClick={onClose}>
      <div className="cal-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cal-header">
          <h2>Head Calibration</h2>
          <button className="cal-close" onClick={onClose}>&times;</button>
        </div>

        {/* API key input */}
        {(state === 'idle' || state === 'error') && (
          <div className="cal-section">
            <label className="cal-label">Anthropic API Key</label>
            <input
              type="password"
              className="cal-input"
              placeholder="sk-ant-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>
        )}

        {/* Preview image */}
        {previewSrc && (
          <div className="cal-preview">
            <img src={previewSrc} alt="Captured frame" />
          </div>
        )}

        {/* Analyzing state */}
        {state === 'analyzing' && (
          <div className="cal-status">
            <div className="spinner" />
            <p>Analyzing head shape with Claude Vision...</p>
          </div>
        )}

        {/* Error state */}
        {state === 'error' && (
          <div className="cal-section">
            <p className="cal-error">{errorMsg}</p>
            <div className="cal-actions">
              <button className="cal-btn primary" onClick={handleRetry}>Retry</button>
            </div>
          </div>
        )}

        {/* Results */}
        {state === 'done' && result && (
          <div className="cal-section">
            <div className="cal-result-header">
              <span className="cal-shape">{result.headShape}</span>
              <span className="cal-confidence">
                Confidence: {Math.round(result.confidence * 100)}%
              </span>
            </div>

            {result.confidence < 0.3 && (
              <p className="cal-warning">
                Low confidence — consider recapturing with better lighting or a clearer frontal view.
              </p>
            )}

            <table className="cal-table">
              <thead>
                <tr>
                  <th>Parameter</th>
                  <th>Default</th>
                  <th>Calibrated</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Radius Scale</td>
                  <td>{DEFAULT_CALIBRATION.radiusScale}</td>
                  <td className="cal-value">{result.radiusScale.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>Y-Offset</td>
                  <td>{DEFAULT_CALIBRATION.skullCenterYOffset}</td>
                  <td className="cal-value">{result.skullCenterYOffset.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>N-I Scale</td>
                  <td>{DEFAULT_CALIBRATION.nasionInionScale}</td>
                  <td className="cal-value">{result.nasionInionScale.toFixed(1)}</td>
                </tr>
                <tr>
                  <td>Coronal</td>
                  <td>{DEFAULT_CALIBRATION.coronalScale}</td>
                  <td className="cal-value">{result.coronalScale.toFixed(2)}</td>
                </tr>
                <tr>
                  <td>IPD</td>
                  <td>{DEFAULT_CALIBRATION.ipdCm} cm</td>
                  <td className="cal-value">{result.ipdCm.toFixed(1)} cm</td>
                </tr>
              </tbody>
            </table>

            {/* Per-electrode offset table */}
            {result.electrodeOffsets && Object.keys(result.electrodeOffsets).length > 0 && (
              <>
                <div className="cal-result-header" style={{ marginTop: '12px' }}>
                  <span className="cal-shape">Per-Electrode Adjustments</span>
                </div>
                <table className="cal-table">
                  <thead>
                    <tr>
                      <th>Electrode</th>
                      <th>R/L</th>
                      <th>Up/Dn</th>
                      <th>Fwd/Bk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(result.electrodeOffsets)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([id, [dx, dy, dz]]) => (
                        <tr key={id}>
                          <td>{id}</td>
                          <td className="cal-value">{formatOffset(dx)}</td>
                          <td className="cal-value">{formatOffset(dy)}</td>
                          <td className="cal-value">{formatOffset(dz)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </>
            )}

            <div className="cal-actions">
              <button className="cal-btn primary" onClick={handleAccept}>Accept</button>
              <button className="cal-btn" onClick={handleRetry}>Retry</button>
            </div>
          </div>
        )}

        {/* Idle — capture button */}
        {state === 'idle' && (
          <div className="cal-section">
            <p className="cal-hint">
              Point the camera at the patient&apos;s face (frontal view) and click Analyze.
              Claude will estimate head shape parameters for more accurate electrode placement.
            </p>
            <div className="cal-actions">
              <button
                className="cal-btn primary"
                onClick={handleCalibrate}
                disabled={!apiKey.trim()}
              >
                Analyze Head Shape
              </button>
              {currentCalibration && (
                <button className="cal-btn danger" onClick={onReset}>
                  Reset to Defaults
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Format a small offset value as a signed string with direction indicator */
function formatOffset(v: number): string {
  const abs = Math.abs(v);
  if (abs < 0.001) return '—';
  return (v >= 0 ? '+' : '') + v.toFixed(3);
}
