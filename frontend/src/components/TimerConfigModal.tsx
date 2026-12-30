import React, { useState } from 'react';
import { Clock, Infinity as InfinityIcon, Play } from 'lucide-react';
import { PlayMode, TimerConfig } from '../types/multiplayer';

interface TimerConfigModalProps {
  mode: PlayMode;
  onConfirm: (config: TimerConfig) => void;
  onCancel?: () => void;
  confirmLabel?: string;
}

const PRESET_MINUTES = [5, 10, 15, 20, 30];

const MODE_LABELS: Record<PlayMode, string> = {
  SINGLE: 'Single Player',
  VS_AI: 'VS AI',
  LOCAL_MULTIPLAYER: 'Local Multiplayer (Same Device)',
  ONLINE_MULTIPLAYER: 'Online Multiplayer (Private Room)',
};

export const TimerConfigModal: React.FC<TimerConfigModalProps> = ({
  mode,
  onConfirm,
  onCancel,
  confirmLabel = 'Continue',
}) => {
  const [timerEnabled, setTimerEnabled] = useState<boolean>(true);
  const [selectedMinutes, setSelectedMinutes] = useState<number>(10);
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [customMinutes, setCustomMinutes] = useState<string>('12');
  const [error, setError] = useState<string>('');

  const handleConfirm = () => {
    if (!timerEnabled) {
      onConfirm({ timerEnabled: false, durationMinutes: null });
      return;
    }
    const mins = isCustom ? Number.parseInt(customMinutes, 10) : selectedMinutes;
    if (Number.isNaN(mins) || mins < 1 || mins > 180) {
      setError('Please enter a custom duration between 1 and 180 minutes.');
      return;
    }
    setError('');
    onConfirm({ timerEnabled: true, durationMinutes: mins });
  };

  return (
    <div className="timer-config-card">
      <div className="timer-config-badge">{MODE_LABELS[mode]}</div>
      <h3>Would you like to enable the timer?</h3>
      <p className="muted-text">
        {mode === 'ONLINE_MULTIPLAYER'
          ? 'Online matches use one authoritative server-side timer synchronized across both devices.'
          : mode === 'LOCAL_MULTIPLAYER'
          ? 'Local matches synchronize one official timer across both player boards.'
          : 'Choose whether to race against a countdown or play with unlimited time.'}
      </p>

      <div className="timer-choice-grid">
        <button
          type="button"
          className={`choice-tile ${timerEnabled ? 'active' : ''}`}
          onClick={() => setTimerEnabled(true)}
        >
          <Clock size={20} />
          <div>
            <strong>1. With Timer</strong>
            <span>Countdown deadline &amp; timed tie-breaker</span>
          </div>
        </button>

        <button
          type="button"
          className={`choice-tile ${!timerEnabled ? 'active' : ''}`}
          onClick={() => {
            setTimerEnabled(false);
            setError('');
          }}
        >
          <InfinityIcon size={20} />
          <div>
            <strong>2. Without Timer</strong>
            <span>Unlimited time (tracks elapsed time)</span>
          </div>
        </button>
      </div>

      {timerEnabled && (
        <div className="duration-section">
          <span className="field-label">Select Countdown Duration</span>
          <div className="preset-pills">
            {PRESET_MINUTES.map((mins) => (
              <button
                key={mins}
                type="button"
                className={`pill-btn ${!isCustom && selectedMinutes === mins ? 'selected' : ''}`}
                onClick={() => {
                  setIsCustom(false);
                  setSelectedMinutes(mins);
                  setError('');
                }}
              >
                {mins} min
              </button>
            ))}
            <button
              type="button"
              className={`pill-btn ${isCustom ? 'selected' : ''}`}
              onClick={() => setIsCustom(true)}
            >
              Custom
            </button>
          </div>

          {isCustom && (
            <div className="custom-duration-row">
              <label htmlFor="custom-minutes-input">Custom duration (minutes):</label>
              <input
                id="custom-minutes-input"
                type="number"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
              />
            </div>
          )}
        </div>
      )}

      {error && <div className="inline-error">{error}</div>}

      <div className="timer-config-actions">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Back
          </button>
        )}
        <button type="button" className="btn-primary" onClick={handleConfirm}>
          <Play size={16} />
          {confirmLabel}
        </button>
      </div>
    </div>
  );
};
