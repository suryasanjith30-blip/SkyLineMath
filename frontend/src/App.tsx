import React, { useState } from 'react';
import { Bot, Globe, History, Layers, User, Users } from 'lucide-react';
import { LocalMultiplayerBoard } from './components/LocalMultiplayerBoard';
import { MatchHistoryPanel } from './components/MatchHistoryPanel';
import { OnlineMultiplayerFlow } from './components/OnlineMultiplayerFlow';
import { SingleAndAiMode } from './components/SingleAndAiMode';
import { TimerConfigModal } from './components/TimerConfigModal';
import { Difficulty, GameType, PlayMode, TimerConfig } from './types/multiplayer';

type Screen = 'HOME' | 'TIMER_SETUP' | 'PLAYING' | 'ONLINE' | 'HISTORY';

export const App: React.FC = () => {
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
          <Layers size={24} />
          <div>
            <h1>Keen + Towers</h1>
            <span>3D Skyscraper &amp; Arithmetic Logic Arena</span>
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
            <History size={15} /> Match History
          </button>
        </nav>
      </header>

      <main className="app-main">
        {screen === 'HOME' && (
          <div className="home-hub">
            <section className="config-banner">
              <h2>Match Setup</h2>
              <div className="setup-fields">
                <label>
                  Game Type
                  <select value={gameType} onChange={(e) => setGameType(e.target.value as GameType)}>
                    <option value="COMBINED">Combined (Keen + Towers)</option>
                    <option value="KEEN">Keen (Math Cages)</option>
                    <option value="TOWERS">Towers (Visibility Clues)</option>
                  </select>
                </label>

                <label>
                  Grid Size
                  <select value={gridSize} onChange={(e) => setGridSize(Number(e.target.value))}>
                    <option value={4}>4 × 4</option>
                    <option value={5}>5 × 5</option>
                    <option value={6}>6 × 6</option>
                    <option value={7}>7 × 7</option>
                  </select>
                </label>

                <label>
                  Difficulty
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                    <option value="EASY">Easy</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HARD">Hard</option>
                  </select>
                </label>

                <label>
                  Player 1 Name
                  <input
                    type="text"
                    maxLength={32}
                    value={player1Name}
                    onChange={(e) => setPlayer1Name(e.target.value)}
                  />
                </label>

                <label>
                  Player 2 Name (Local)
                  <input
                    type="text"
                    maxLength={32}
                    value={player2Name}
                    onChange={(e) => setPlayer2Name(e.target.value)}
                  />
                </label>
              </div>
            </section>

            <section className="mode-cards-grid">
              <button type="button" className="mode-card" onClick={() => launchMode('SINGLE')}>
                <User size={28} />
                <h3>Single Player</h3>
                <p>Independent puzzle &amp; 3D tower map with optional countdown timer.</p>
              </button>

              <button type="button" className="mode-card" onClick={() => launchMode('VS_AI')}>
                <Bot size={28} />
                <h3>VS AI</h3>
                <p>Race against an adaptive AI solver with your own independent game clock.</p>
              </button>

              <button
                type="button"
                className="mode-card highlight"
                onClick={() => launchMode('LOCAL_MULTIPLAYER')}
              >
                <Users size={28} />
                <h3>Local Multiplayer</h3>
                <p>Two side-by-side independent boards &amp; 3D maps on the same device.</p>
              </button>

              <button
                type="button"
                className="mode-card highlight"
                onClick={() => launchMode('ONLINE_MULTIPLAYER')}
              >
                <Globe size={28} />
                <h3>Online Multiplayer</h3>
                <p>Create or join private rooms across devices with Spring Boot WebSocket &amp; MySQL.</p>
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
    </div>
  );
};

export default App;
