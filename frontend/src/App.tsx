import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  HelpCircle,
  Moon,
  Play,
  Settings,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import blockTowersBg from './assets/block-towers-bg.jpg';
import { LocalMultiplayerBoard } from './components/LocalMultiplayerBoard';
import { SettingsModal } from './components/SettingsModal';
import { SingleAndAiMode } from './components/SingleAndAiMode';
import { TimerConfigModal } from './components/TimerConfigModal';
import { useGameSettings } from './hooks/useGameSettings';
import { Difficulty, GameType, PlayMode, TimerConfig } from './types/multiplayer';

type Screen = 'FRONT' | 'MODES' | 'TIMER_SETUP' | 'PLAYING';

interface AppHistoryState {
  screen: Screen;
  selectedMode: PlayMode;
  timerConfig: TimerConfig;
  depth: number;
  modesDepth?: number;
}

const DEFAULT_TIMER_CONFIG: TimerConfig = {
  timerEnabled: true,
  durationMinutes: 10,
};

const SCREEN_HASHES: Record<Screen, string> = {
  FRONT: '#home',
  MODES: '#modes',
  TIMER_SETUP: '#setup',
  PLAYING: '#play',
};

function parseScreenFromHash(hash: string): Screen {
  switch (hash) {
    case '#modes':
      return 'MODES';
    case '#setup':
      return 'TIMER_SETUP';
    case '#play':
      return 'PLAYING';
    default:
      return 'FRONT';
  }
}

function isValidScreen(value: unknown): value is Screen {
  return value === 'FRONT' || value === 'MODES' || value === 'TIMER_SETUP' || value === 'PLAYING';
}

function isValidPlayMode(value: unknown): value is PlayMode {
  return value === 'SINGLE' || value === 'VS_AI' || value === 'LOCAL_MULTIPLAYER';
}

function readInitialHistoryState(): AppHistoryState {
  const raw = window.history.state as Partial<AppHistoryState> | null;
  if (raw && isValidScreen(raw.screen)) {
    return {
      screen: raw.screen,
      selectedMode: isValidPlayMode(raw.selectedMode) ? raw.selectedMode : 'SINGLE',
      timerConfig: raw.timerConfig ?? DEFAULT_TIMER_CONFIG,
      depth: typeof raw.depth === 'number' ? raw.depth : 0,
      modesDepth: typeof raw.modesDepth === 'number' ? raw.modesDepth : undefined,
    };
  }
  const initialScreen = parseScreenFromHash(window.location.hash);
  return {
    screen: initialScreen,
    selectedMode: 'SINGLE',
    timerConfig: DEFAULT_TIMER_CONFIG,
    depth: 0,
    modesDepth: initialScreen === 'MODES' ? 0 : undefined,
  };
}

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
  const { settings, updateSettings, resetSettings } = useGameSettings();
  const [showRules, setShowRules] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [initialNav] = useState<AppHistoryState>(() => readInitialHistoryState());
  const [screen, setScreen] = useState<Screen>(initialNav.screen);
  const [selectedMode, setSelectedMode] = useState<PlayMode>(initialNav.selectedMode);

  const [gameType, setGameType] = useState<GameType>(settings.defaultGameType);
  const [gridSize, setGridSize] = useState<number>(settings.defaultGridSize);
  const [difficulty, setDifficulty] = useState<Difficulty>(settings.defaultDifficulty);
  const [player1Name, setPlayer1Name] = useState<string>(settings.player1Name);
  const [player2Name, setPlayer2Name] = useState<string>(settings.player2Name);
  const [timerConfig, setTimerConfig] = useState<TimerConfig>(initialNav.timerConfig);

  // Sync match setup defaults when user edits defaults in Settings
  useEffect(() => {
    setGameType(settings.defaultGameType);
    setGridSize(settings.defaultGridSize);
    setDifficulty(settings.defaultDifficulty);
    setPlayer1Name(settings.player1Name);
    setPlayer2Name(settings.player2Name);
  }, [
    settings.defaultGameType,
    settings.defaultGridSize,
    settings.defaultDifficulty,
    settings.player1Name,
    settings.player2Name,
  ]);

  // Register initial browser history entry and handle browser Back/Forward buttons
  useEffect(() => {
    window.history.replaceState(initialNav, '', SCREEN_HASHES[initialNav.screen]);

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as Partial<AppHistoryState> | null;
      const nextScreen =
        state && isValidScreen(state.screen)
          ? state.screen
          : parseScreenFromHash(window.location.hash);

      setShowRules(false);
      setShowSettings(false);
      setScreen(nextScreen);
      if (state && isValidPlayMode(state.selectedMode)) {
        setSelectedMode(state.selectedMode);
      }
      if (state?.timerConfig) {
        setTimerConfig(state.timerConfig);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [initialNav]);

  const navigateTo = useCallback(
    (nextScreen: Screen, options?: { mode?: PlayMode; timerConfig?: TimerConfig }) => {
      const nextMode = options?.mode ?? selectedMode;
      const nextTimer = options?.timerConfig ?? timerConfig;

      if (
        nextScreen === screen &&
        nextMode === selectedMode &&
        nextTimer === timerConfig
      ) {
        return;
      }

      const currentState = window.history.state as Partial<AppHistoryState> | null;
      const currentDepth = typeof currentState?.depth === 'number' ? currentState.depth : 0;
      const nextDepth = currentDepth + 1;
      const nextModesDepth =
        nextScreen === 'MODES'
          ? nextDepth
          : nextScreen === 'TIMER_SETUP' || nextScreen === 'PLAYING'
          ? currentState?.modesDepth
          : undefined;

      const nextState: AppHistoryState = {
        screen: nextScreen,
        selectedMode: nextMode,
        timerConfig: nextTimer,
        depth: nextDepth,
        modesDepth: nextModesDepth,
      };

      window.history.pushState(nextState, '', SCREEN_HASHES[nextScreen]);
      setSelectedMode(nextMode);
      setTimerConfig(nextTimer);
      setScreen(nextScreen);
    },
    [screen, selectedMode, timerConfig]
  );

  const launchMode = (mode: PlayMode) => {
    navigateTo('TIMER_SETUP', { mode });
  };

  const handleBackToModes = useCallback(() => {
    const currentState = window.history.state as Partial<AppHistoryState> | null;
    if (
      typeof currentState?.depth === 'number' &&
      typeof currentState?.modesDepth === 'number' &&
      currentState.depth > currentState.modesDepth
    ) {
      window.history.go(currentState.modesDepth - currentState.depth);
    } else {
      navigateTo('MODES');
    }
  }, [navigateTo]);

  return (
    <div>
      <header className="app-header-bar">
        <div className="app-header-inner">
          <div className="brand-lockup" onClick={() => navigateTo('FRONT')} role="button" tabIndex={0}>
            <div className="brand-mark">K+</div>
            <h1>Keen + Towers</h1>
          </div>

          <nav className="top-nav">
            <button
              type="button"
              className={`nav-btn ${screen === 'FRONT' ? 'active' : ''}`}
              onClick={() => navigateTo('FRONT')}
            >
              Home
            </button>
            <button
              type="button"
              className={`nav-btn ${screen === 'MODES' ? 'active' : ''}`}
              onClick={() => navigateTo('MODES')}
            >
              Play
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Settings"
              title="Settings"
              onClick={() => setShowSettings(true)}
            >
              <Settings size={17} />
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
              title={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() =>
                updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
            >
              {settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </nav>
        </div>
      </header>

      <main className={screen === 'FRONT' ? 'front-main' : 'app-shell'}>
        {screen === 'FRONT' && (
          <section
            className="front-hero"
            style={{ backgroundImage: `url(${blockTowersBg})` }}
          >
            <div className="front-hero-scrim" />
            <div className="front-hero-content">
              <div className="front-eyebrow">Arithmetic Cages &amp; Skyline Logic</div>
              <h2 className="front-title">Keen + Towers</h2>
              <p className="front-subtitle">
                Build the grid so every row and column holds 1–N once, every cage hits its math target,
                and every block tower matches the skyline clues.
              </p>

              <div className="front-actions">
                <button
                  type="button"
                  className="btn-primary front-play-btn"
                  onClick={() => navigateTo('MODES')}
                >
                  <Play size={17} /> Play
                </button>
                <button
                  type="button"
                  className="btn-secondary front-secondary-btn"
                  onClick={() => setShowSettings(true)}
                >
                  <Settings size={16} /> Settings
                </button>
                <button
                  type="button"
                  className="btn-secondary front-secondary-btn"
                  onClick={() => setShowRules(true)}
                >
                  <HelpCircle size={16} /> How to Play
                </button>
              </div>

              <div className="front-quick-meta">
                <span>
                  Current defaults: <strong>{gameType}</strong> • <strong>{gridSize}×{gridSize}</strong> •{' '}
                  <strong>{difficulty}</strong>
                </span>
              </div>
            </div>
          </section>
        )}

        {screen === 'MODES' && (
          <div className="home-layout">
            <section className="config-banner">
              <div className="home-intro">
                <h2>Choose a Puzzle</h2>
                <p>Configure this match or adjust defaults anytime in Settings.</p>
              </div>

              <div className="setup-stack">
                <div className="setup-group">
                  <span className="field-label">Puzzle Type</span>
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
              </div>
            </section>

            <section className="mode-list">
              <button type="button" className="mode-row-btn primary-mode" onClick={() => launchMode('SINGLE')}>
                <div className="mode-row-left">
                  <div className="mode-icon-circle">
                    <User size={19} />
                  </div>
                  <div>
                    <h3>Single Player</h3>
                    <p>Play solo with 3D towers and Backtracking / Branch-and-Bound solver playback.</p>
                  </div>
                </div>
                <ArrowRight size={18} className="mode-arrow" />
              </button>

              <button type="button" className="mode-row-btn" onClick={() => launchMode('VS_AI')}>
                <div className="mode-row-left">
                  <div className="mode-icon-circle">
                    <Bot size={19} />
                  </div>
                  <div>
                    <h3>VS AI</h3>
                    <p>Race the Branch-and-Bound solver and compare nodes explored &amp; timing.</p>
                  </div>
                </div>
                <ArrowRight size={18} className="mode-arrow" />
              </button>

              <button
                type="button"
                className="mode-row-btn"
                onClick={() => launchMode('LOCAL_MULTIPLAYER')}
              >
                <div className="mode-row-left">
                  <div className="mode-icon-circle">
                    <Users size={19} />
                  </div>
                  <div>
                    <h3>Local Multiplayer</h3>
                    <p>Two independent boards side by side on the same device.</p>
                  </div>
                </div>
                <ArrowRight size={18} className="mode-arrow" />
              </button>
            </section>
          </div>
        )}

        {screen === 'TIMER_SETUP' && (
          <div className="centered-stage">
            <TimerConfigModal
              mode={selectedMode}
              confirmLabel="Start Match"
              onCancel={handleBackToModes}
              onConfirm={(cfg) => {
                navigateTo('PLAYING', { timerConfig: cfg });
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
            settings={settings}
            onExit={handleBackToModes}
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
            settings={settings}
            onExit={handleBackToModes}
          />
        )}
      </main>

      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onReset={resetSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showRules && (
        <div className="modal-backdrop" onClick={() => setShowRules(false)}>
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3 style={{ margin: 0 }}>How to Play</h3>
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
                <strong>No Repeats:</strong> Fill every row and column of the N×N grid with digits{' '}
                <code>1..N</code> once each.
              </li>
              <li>
                <strong>Keen Cages:</strong> Bold-bordered cages show a target and operator (<code>+</code>,{' '}
                <code>−</code>, <code>×</code>, <code>÷</code>) that the cells inside must produce.
              </li>
              <li>
                <strong>Tower Clues:</strong> Edge numbers show how many buildings are visible from that side—taller buildings hide shorter ones behind them.
              </li>
              <li>
                <strong>Controls:</strong> Click any cell and type <code>1..N</code>, press <code>Backspace</code> to clear, or use Arrow keys to move.
              </li>
            </ul>
            <button type="button" className="btn-primary full-width" onClick={() => setShowRules(false)}>
              Back to Game
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
