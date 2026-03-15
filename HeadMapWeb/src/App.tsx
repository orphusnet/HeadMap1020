import { useRef, useState, useCallback } from 'react';
import './App.css';
import type { MontageName } from './data/electrodes';
import type { ViewMode } from './utils/headPose';
import { useFaceMesh } from './hooks/useFaceMesh';
import { useHeadMeasurements } from './hooks/useHeadMeasurements';
import { useAutoCalibrate } from './hooks/useAutoCalibrate';
import ElectrodeOverlay from './components/ElectrodeOverlay';
import CalibrationModal from './components/CalibrationModal';
import type { CalibrationParams } from './utils/calibration';
import { loadCalibration, saveCalibration, clearCalibration } from './utils/calibration';

const MONTAGES: MontageName[] = ['10-20', '10-10', 'PSG'];
const VIEW_MODE_LABELS: { mode: ViewMode; label: string }[] = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'frontal', label: 'Front' },
  { mode: 'superior', label: 'Top' },
  { mode: 'left', label: 'Left' },
  { mode: 'right', label: 'Right' },
  { mode: 'posterior', label: 'Back' },
];
const VIDEO_W = 640;
const VIDEO_H = 480;

function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [montage, setMontage] = useState<MontageName>('10-20');
  const [viewMode, setViewMode] = useState<ViewMode>('auto');
  const [showCalibration, setShowCalibration] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationParams | null>(loadCalibration);

  const {
    isLoading,
    isTracking,
    error,
    landmarks,
    transformMatrix,
    trackingLostAt,
    facingMode,
    switchCamera,
    startCamera,
  } = useFaceMesh(videoRef);

  const measurements = useHeadMeasurements(landmarks, VIDEO_W, VIDEO_H, calibration);

  // Auto-calibrate when API key is in .env and face is first detected
  const handleAutoCalibrated = useCallback((params: CalibrationParams) => {
    setCalibration(params);
  }, []);
  const { autoCalStatus } = useAutoCalibrate({
    videoRef,
    isTracking,
    currentCalibration: calibration,
    onCalibrated: handleAutoCalibrated,
  });

  // Tracking badge: active (green), cached (amber), inactive (red)
  const trackingBadgeClass = isTracking
    ? 'active'
    : landmarks
      ? 'cached'
      : 'inactive';
  const trackingBadgeText = isTracking
    ? 'Tracking'
    : landmarks
      ? 'Paused — last pose'
      : 'No face detected';

  return (
    <div className="app">
      {/* Header */}
      <div className="header">
        <div>
          <h1>HeadMap AR</h1>
          <div className="subtitle">EEG Electrode Placement Guide</div>
        </div>
        <div className="badge">Web AR · MediaPipe</div>
      </div>

      {/* Camera + Overlay */}
      <div className="camera-container">
        <video
          ref={videoRef}
          playsInline
          muted
          style={{
            display: isLoading || error ? 'none' : 'block',
            transform: facingMode === 'user' && viewMode === 'auto' ? 'scaleX(-1)' : 'none',
          }}
        />

        <ElectrodeOverlay
          landmarks={landmarks}
          transformMatrix={transformMatrix}
          montage={montage}
          viewMode={viewMode}
          width={VIDEO_W}
          height={VIDEO_H}
          isTracking={isTracking}
          trackingLostAt={trackingLostAt}
          mirrored={facingMode === 'user'}
          calibration={calibration}
        />

        {/* Camera toggle button */}
        {!isLoading && !error && (
          <button
            className="camera-toggle-btn"
            onClick={switchCamera}
            title={`Switch to ${facingMode === 'user' ? 'rear' : 'front'} camera`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span>{facingMode === 'user' ? 'Rear' : 'Front'}</span>
          </button>
        )}

        {/* Tracking status badge */}
        {!isLoading && !error && (
          <div className={`tracking-badge ${trackingBadgeClass}`}>
            {autoCalStatus === 'calibrating'
              ? 'Auto-calibrating…'
              : trackingBadgeText}
          </div>
        )}

        {/* Loading / Error states */}
        {isLoading && (
          <div className="camera-status">
            <div className="spinner" />
            <p>Initialising camera &amp; face mesh…</p>
          </div>
        )}
        {error && (
          <div className="camera-status">
            <p className="error">{error}</p>
            {!navigator.mediaDevices ? (
              <p>
                Camera requires a secure context (HTTPS or localhost).
              </p>
            ) : (
              <>
                <p>
                  Make sure camera access is allowed.<br />
                  On iOS, use Safari. On Android, use Chrome.
                </p>
                <button className="camera-request-btn" onClick={startCamera}>
                  Request Camera Access
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="controls">
        <div className="section-label">Montage System</div>
        <div className="montage-selector">
          {MONTAGES.map((m) => (
            <button
              key={m}
              className={`montage-btn ${m === montage ? 'active' : ''}`}
              onClick={() => setMontage(m)}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="section-label">View</div>
        <div className="view-selector">
          {VIEW_MODE_LABELS.map(({ mode, label }) => (
            <button
              key={mode}
              className={`view-btn ${mode === viewMode ? 'active' : ''}`}
              onClick={() => setViewMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="calibration-row">
          <button
            className="calibrate-btn"
            onClick={() => setShowCalibration(true)}
          >
            {calibration ? 'Recalibrate' : 'Calibrate'}
          </button>
          {calibration && (
            <span className="calibration-badge">
              {calibration.headShape} ({Math.round(calibration.confidence * 100)}%)
            </span>
          )}
        </div>

        <div className="measurements">
          <div className="measurement">
            <div className="label">Nasion–Inion</div>
            <div className={`value ${measurements ? 'measuring' : ''}`}>
              {measurements ? measurements.nasionInionCm : '—'}
              {measurements && <span className="unit"> cm</span>}
            </div>
          </div>
          <div className="measurement">
            <div className="label">Coronal</div>
            <div className={`value ${measurements ? 'measuring' : ''}`}>
              {measurements ? measurements.coronalCm : '—'}
              {measurements && <span className="unit"> cm</span>}
            </div>
          </div>
          <div className="measurement">
            <div className="label">Circumference</div>
            <div className={`value ${measurements ? 'measuring' : ''}`}>
              {measurements ? measurements.circumferenceCm : '—'}
              {measurements && <span className="unit"> cm</span>}
            </div>
          </div>
        </div>
      </div>
      {showCalibration && (
        <CalibrationModal
          videoRef={videoRef}
          currentCalibration={calibration}
          onAccept={(params) => {
            setCalibration(params);
            saveCalibration(params);
            setShowCalibration(false);
          }}
          onReset={() => {
            setCalibration(null);
            clearCalibration();
            setShowCalibration(false);
          }}
          onClose={() => setShowCalibration(false)}
        />
      )}
    </div>
  );
}

export default App;
