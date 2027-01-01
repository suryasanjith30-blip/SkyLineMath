import React, { useEffect, useState } from 'react';
import {
  Bot,
  Globe,
  HelpCircle,
  History,
  Layers,
  Moon,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { LocalMultiplayerBoard } from './components/LocalMultiplayerBoard';
import { MatchHistoryPanel } from './components/MatchHistoryPanel';
import { OnlineMultiplayerFlow } from './components/OnlineMultiplayerFlow';
import { SingleAndAiMode } from './components/SingleAndAiMode';
import { TimerConfigModal } from './components/TimerConfigModal';
import { Difficulty, GameType, PlayMode, TimerConfig } from './types/multiplayer';

type Screen = 'HOME' | 'TIMER_SETUP' | 'PLAYING' | 'ONLINE' | 'HISTORY';
export type ThemeMode = 'light' | 'dark';

const GAME_TYPES: { value: GameType; label: string }[] = [
  { value: 'COMBINED', label: 'Combined' },
  { value: 'KEEN', label: 'Keen' },
  { value: 'TOWERS', label: 'Towers' },
];

const GRID_SIZES = [4, 5, 6, 7];
const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'EASY', label: 'Easy' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HARD', label: 'Hard' },
];

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('keen_towers_theme');
    return saved === 'light' || saved === 'dark' ? saved : 'light';
  });
  const [showRules, setShowRules] = useState<boolean>(false);
  const [screen, setScreen] = useState<Screen>('HOME');
  const [selectedMode, setSelectedMode] = useState<PlayMode>('SINGLE');
  const [gameType, setGameType] = useState<GameType>('COMBINED');
  const [gridSize, setGridSize] = useState<number>(4);
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [player1Name, setPlayer1Name] = useState<string>('Player 1');
  const [player2Name, setPlayer2Name] = useState<string>('Player 2');
  const [timerConfig, setTimerConfig] = useState<TimerConfig>({
    timerEnabled: true,
    durationMinutes: 10,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('keen_towers_theme', theme);
  }, [theme]);

  const launchMode = (mode: PlayMode) => {
    setSelectedMode(mode);
    if (mode === 'ONLINE_MULTIPLAYER') {
      setScreen('ONLINE');
    } else {
      setScreen('TIMER_SETUP');
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-lockup" onClick={() => setScreen('HOME')} role="button" tabIndex={0}>
          <div className="brand-icon-box">
            <Layers size={20} />
          </div>
          <div>
            <h1>Keen + Towers</h1>
            <span>Logic Cages &amp; 3D Skyscrapers</span>
          </div>
        </div>

        <nav className="top-nav">
          <button
            type="button"
            className={`nav-btn ${screen === 'HOME' ? 'active' : ''}`}
            onClick={() => setScreen('HOME')}
          >
            Modes
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'ONLINE' ? 'active' : ''}`}
            onClick={() => setScreen('ONLINE')}
          >
            <Globe size={15} /> Online Multiplayer
          </button>
          <button
            type="button"
            className={`nav-btn ${screen === 'HISTORY' ? 'active' : ''}`}
            onClick={() => setScreen('HISTORY')}
          >
            <History size={15} /> History
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="How to play"
            title="How to play"
            onClick={() => setShowRules(true)}
          >
            <HelpCircle size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Toggle theme"
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </nav>
      </header>

      <main className="app-main">
        {screen === 'HOME' && (
          <div className="home-hub">
            <section className="config-banner">
              <div className="home-hero">
                <div>
                  <h2>New Match Setup</h2>
                  <p className="muted-text" style={{ margin: 0 }}>
                    Choose your puzzle rules, grid size, and player names, then pick a game mode below.
                  </p>
                </div>
                <span className="config-pill">
                  {gameType} • {gridSize}×{gridSize} • {difficulty}
                </span>
              </div>

              <div className="setup-grid-modern">
                <div className="setup-group">
                  <span className="field-label">Game Type</span>
                  <div className="segmented-row">
                    {GAME_TYPES.map((gt) => (
                      <button
                        key={gt.value}
                        type="button"
                        className={`seg-btn ${gameType === gt.value ? 'active' : ''}`}
                        onClick={() => setGameType(gt.value)}
                      >
                        {gt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setup-group">
                  <span className="field-label">Grid Size</span>
                  <div className="segmented-row">
                    {GRID_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={`seg-btn ${gridSize === sz ? 'active' : ''}`}
                        onClick={() => setGridSize(sz)}
                      >
                        {sz}×{sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="setup-group">
                  <span className="field-label">Difficulty</span>
                  <div className="segmented-row">
                    {DIFFICULTIES.map((df) => (
                      <button
                        key={df.value}
                        type="button"
                        className={`seg-btn ${difficulty === df.value ? 'active' : ''}`}
                        onClick={() => setDifficulty(df.value)}
                      >
                        {df.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="setup-fields">
                <label>
                  Player 1 Name
                  <input
                    type="text"
                    maxLength={32}
                    value={player1Name}
                    onChange={(e) => setPlayer1Name(e.target.value)}
                    placeholder="Player 1"
                  />
                </label>

                <label>
                  Player 2 Name (Local)
                  <input
                    type="text"
                    maxLength={32}
                    value={player2Name}
                    onChange={(e) => setPlayer2Name(e.target.value)}
                    placeholder="Player 2"
                  />
                </label>
              </div>
            </section>

            <section className="mode-cards-grid">
              <button type="button" className="mode-card" onClick={() => launchMode('SINGLE')}>
                <div className="mode-card-top">
                  <div className="mode-icon-pill">
                    <User size={19} />
                  </div>
                  <span className="mode-tag">Solo + Solver</span>
                </div>
                <h3>Single Player</h3>
                <p>Solve independently with 3D towers and live Backtracking &amp; Branch-and-Bound inspection.</p>
              </button>

              <button type="button" className="mode-card" onClick={() => launchMode('VS_AI')}>
                <div className="mode-card-top">
                  <div className="mode-icon-pill">
                    <Bot size={19} />
                  </div>
                  <span className="mode-tag">AI Race</span>
                </div>
                <h3>VS AI</h3>
                <p>Compete against the Branch-and-Bound solver with your own timer and comparison metrics.</p>
              </button>

              <button
                type="button"
                className="mode-card highlight"
                onClick={() => launchMode('LOCAL_MULTIPLAYER')}
              >
                <div className="mode-card-top">
                  <div className="mode-icon-pill">
                    <Users size={19} />
                  </div>
                  <span className="mode-tag">Same Device</span>
                </div>
                <h3>Local Multiplayer</h3>
                <p>Two side-by-side independent boards &amp; 3D maps sharing a synchronized match clock.</p>
              </button>

              <button
                type="button"
                className="mode-card highlight"
                onClick={() => launchMode('ONLINE_MULTIPLAYER')}
              >
                <div className="mode-card-top">
                  <div className="mode-icon-pill">
                    <Globe size={19} />
                  </div>
                  <span className="mode-tag">Cross-Device</span>
                </div>
                <h3>Online Multiplayer</h3>
                <p>Create or join private rooms across devices with live STOMP sync and server validation.</p>
              </button>
            </section>
          </div>
        )}

        {screen === 'TIMER_SETUP' && (
          <div className="centered-stage">
            <TimerConfigModal
              mode={selectedMode}
              confirmLabel="Start Match"
              onCancel={() => setScreen('HOME')}
              onConfirm={(cfg) => {
                setTimerConfig(cfg);
                setScreen('PLAYING');
              }}
            />
          </div>
        )}

        {screen === 'PLAYING' && selectedMode === 'LOCAL_MULTIPLAYER' && (
          <LocalMultiplayerBoard
            player1Name={player1Name.trim() || 'Player 1'}
            player2Name={player2Name.trim() || 'Player 2'}
            gameType={gameType}
            gridSize={gridSize}
            difficulty={difficulty}
            timerConfig={timerConfig}
            onExit={() => setScreen('HOME')}
          />
        )}

        {screen === 'PLAYING' && (selectedMode === 'SINGLE' || selectedMode === 'VS_AI') && (
          <SingleAndAiMode
            mode={selectedMode}
            playerName={player1Name.trim() || 'Player 1'}
            gameType={gameType}
            gridSize={gridSize}
            difficulty={difficulty}
            timerConfig={timerConfig}
            onExit={() => setScreen('HOME')}
          />
        )}

        {screen === 'ONLINE' && <OnlineMultiplayerFlow onExit={() => setScreen('HOME')} />}

        {screen === 'HISTORY' && <MatchHistoryPanel />}
      </main>

      {showRules && (
        <div className="modal-backdrop" onClick={() => setShowRules(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3 style={{ margin: 0 }}>How to Play Keen + Towers</h3>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close rules"
                onClick={() => setShowRules(false)}
              >
                <X size={16} />
              </button>
            </div>
            <ul className="rules-list">
              <li>
                <strong>Latin Square:</strong> Fill each row and column of the N×N grid with digits{' '}
                <code>1..N</code> without repeats.
              </li>
              <li>
                <strong>Keen Cages:</strong> Bold-bordered regions show a target and operation (<code>+</code>,{' '}
                <code>−</code>, <code>×</code>, <code>÷</code>). The digits inside each cage must combine to hit that target.
              </li>
              <li>
                <strong>Tower Clues:</strong> Edge numbers indicate how many buildings are visible from that side—taller buildings block shorter ones behind them.
              </li>
              <li>
                <strong>Controls:</strong> Click any cell and type <code>1..N</code>, use <code>Backspace</code> to clear, or arrow keys to navigate. Watch the 3D Skyline update live!
              </li>
            </ul>
            <button type="button" className="btn-primary full-width" onClick={() => setShowRules(false)}>
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
