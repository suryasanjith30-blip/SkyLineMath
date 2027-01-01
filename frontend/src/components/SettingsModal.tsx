import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Difficulty, GameType } from '../types/multiplayer';
import { GameSettings } from '../types/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onReset,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog settings-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <h3 style={{ margin: 0 }}>Settings</h3>
          <button type="button" className="icon-btn" aria-label="Close settings" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="settings-sections">
          <div className="setup-group">
            <span className="field-label">Appearance</span>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${settings.theme === 'light' ? 'active' : ''}`}
                onClick={() => onUpdate({ theme: 'light' })}
              >
                Light (Paper)
              </button>
              <button
                type="button"
                className={`seg-btn ${settings.theme === 'dark' ? 'active' : ''}`}
                onClick={() => onUpdate({ theme: 'dark' })}
              >
                Dark (Obsidian)
              </button>
            </div>
          </div>

          <div className="setup-group">
            <span className="field-label">Default Puzzle Type</span>
            <div className="segmented-row">
              {(['COMBINED', 'KEEN', 'TOWERS'] as GameType[]).map((gt) => (
                <button
                  key={gt}
                  type="button"
                  className={`seg-btn ${settings.defaultGameType === gt ? 'active' : ''}`}
                  onClick={() => onUpdate({ defaultGameType: gt })}
                >
                  {gt === 'COMBINED' ? 'Combined' : gt === 'KEEN' ? 'Keen' : 'Towers'}
                </button>
              ))}
            </div>
          </div>

          <div className="setup-group">
            <span className="field-label">Default Grid Size</span>
            <div className="segmented-row">
              {[4, 5, 6, 7].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  className={`seg-btn ${settings.defaultGridSize === sz ? 'active' : ''}`}
                  onClick={() => onUpdate({ defaultGridSize: sz })}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <div className="setup-group">
            <span className="field-label">Default Difficulty</span>
            <div className="segmented-row">
              {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((df) => (
                <button
                  key={df}
                  type="button"
                  className={`seg-btn ${settings.defaultDifficulty === df ? 'active' : ''}`}
                  onClick={() => onUpdate({ defaultDifficulty: df })}
                >
                  {df === 'EASY' ? 'Easy' : df === 'MEDIUM' ? 'Medium' : 'Hard'}
                </button>
              ))}
            </div>
          </div>

          <div className="setup-fields">
            <label>
              Player 1 Name
              <input
                type="text"
                maxLength={32}
                value={settings.player1Name}
                onChange={(e) => onUpdate({ player1Name: e.target.value })}
              />
            </label>
            <label>
              Player 2 Name
              <input
                type="text"
                maxLength={32}
                value={settings.player2Name}
                onChange={(e) => onUpdate({ player2Name: e.target.value })}
              />
            </label>
          </div>

          <div className="settings-toggles">
            <label className="setting-toggle-row">
              <div>
                <strong>Highlight Row &amp; Column Peers</strong>
                <span>Subtly shade matching rows, columns, and identical numbers</span>
              </div>
              <input
                type="checkbox"
                checked={settings.highlightPeers}
                onChange={(e) => onUpdate({ highlightPeers: e.target.checked })}
              />
            </label>

            <label className="setting-toggle-row">
              <div>
                <strong>3D Building Map</strong>
                <span>Show the live interactive 3D tower skyline alongside the grid</span>
              </div>
              <input
                type="checkbox"
                checked={settings.show3DMap}
                onChange={(e) => onUpdate({ show3DMap: e.target.checked })}
              />
            </label>

            <label className="setting-toggle-row">
              <div>
                <strong>Tactile Click Sound</strong>
                <span>Play a subtle wooden tap sound when placing digits</span>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => onUpdate({ soundEnabled: e.target.checked })}
              />
            </label>

            <label className="setting-toggle-row">
              <div>
                <strong>Keyboard Shortcut Hint</strong>
                <span>Show keyboard controls beneath the digit pad</span>
              </div>
              <input
                type="checkbox"
                checked={settings.showKeyboardHints}
                onChange={(e) => onUpdate({ showKeyboardHints: e.target.checked })}
              />
            </label>
          </div>
        </div>

        <div className="settings-footer">
          <button type="button" className="btn-secondary" onClick={onReset}>
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
