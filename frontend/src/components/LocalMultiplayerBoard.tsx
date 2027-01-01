import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lightbulb, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { CellCoord, Difficulty, GameType, PuzzlePublicConfig, TimerConfig } from '../types/multiplayer';
import { GameSettings } from '../types/settings';
import {
  generateLocalPuzzle,
  LocalValidationResult,
  validateLocalBoard,
} from '../utils/puzzleLocalEngine';
import { PuzzleGrid } from './PuzzleGrid';
import { TowerMap3D } from './TowerMap3D';

interface LocalMultiplayerBoardProps {
  player1Name: string;
  player2Name: string;
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  timerConfig: TimerConfig;
  settings?: GameSettings;
  onExit: () => void;
}

interface PlayerPanelState {
  board: number[][];
  undoStack: number[][][];
  selectedCell: CellCoord | null;
  validation: LocalValidationResult;
  hintsUsed: number;
  completed: boolean;
  completionTimeMs: number | null;
  feedbackText: string;
}

interface LocalResultSummary {
  winnerLabel: string;
  reason: string;
  p1Correct: number;
  p2Correct: number;
  totalCells: number;
  p1TimeMs: number | null;
  p2TimeMs: number | null;
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LocalMultiplayerBoard: React.FC<LocalMultiplayerBoardProps> = ({
  player1Name,
  player2Name,
  gameType,
  gridSize,
  difficulty,
  timerConfig,
  settings,
  onExit,
}) => {
  const [puzzleData, setPuzzleData] = useState<{ config: PuzzlePublicConfig; solution: number[][] }>(() =>
    generateLocalPuzzle(gameType, gridSize, difficulty)
  );
  const [matchStartedAt, setMatchStartedAt] = useState<number>(() => Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    timerConfig.timerEnabled && timerConfig.durationMinutes ? timerConfig.durationMinutes * 60 : null
  );
  const [result, setResult] = useState<LocalResultSummary | null>(null);

  const createInitialPanel = (config: PuzzlePublicConfig, solution: number[][]): PlayerPanelState => {
    const board = cloneGrid(config.initialGrid);
    const validation = validateLocalBoard(config, solution, board);
    return {
      board,
      undoStack: [],
      selectedCell: null,
      validation,
      hintsUsed: 0,
      completed: false,
      completionTimeMs: null,
      feedbackText: 'Ready! Independent board initialized.',
    };
  };

  // Strictly separate state management for Player 1 (Left) and Player 2 (Right)
  const [p1State, setP1State] = useState<PlayerPanelState>(() =>
    createInitialPanel(puzzleData.config, puzzleData.solution)
  );
  const [p2State, setP2State] = useState<PlayerPanelState>(() =>
    createInitialPanel(puzzleData.config, puzzleData.solution)
  );

  useEffect(() => {
    if (result) return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - matchStartedAt) / 1000);
      setElapsedSeconds(elapsed);

      if (timerConfig.timerEnabled && timerConfig.durationMinutes) {
        const totalSec = timerConfig.durationMinutes * 60;
        const rem = Math.max(0, totalSec - elapsed);
        setRemainingSeconds(rem);

        if (rem <= 0) {
          setResult((prev) => {
            if (prev) return prev;
            const c1 = p1State.validation.correctCells;
            const c2 = p2State.validation.correctCells;
            const winnerLabel =
              c1 > c2 ? `${player1Name} Wins!` : c2 > c1 ? `${player2Name} Wins!` : 'Match Draw!';
            const reason =
              c1 === c2
                ? `Time expired with equal correct cells (${c1}/${puzzleData.config.gridSize ** 2}).`
                : `Time expired — more correctly completed cells (${c1} vs ${c2}).`;
            return {
              winnerLabel,
              reason,
              p1Correct: c1,
              p2Correct: c2,
              totalCells: puzzleData.config.gridSize ** 2,
              p1TimeMs: p1State.completionTimeMs,
              p2TimeMs: p2State.completionTimeMs,
            };
          });
        }
      }
    }, 500);

    return () => window.clearInterval(interval);
  }, [
    result,
    matchStartedAt,
    timerConfig,
    p1State.validation.correctCells,
    p2State.validation.correctCells,
    p1State.completionTimeMs,
    p2State.completionTimeMs,
    player1Name,
    player2Name,
    puzzleData.config.gridSize,
  ]);

  const updatePlayerCell = (
    playerSlot: 1 | 2,
    row: number,
    col: number,
    value: number
  ) => {
    if (result) return;
    if (puzzleData.config.initialGrid[row][col] !== 0) return;

    const setter = playerSlot === 1 ? setP1State : setP2State;
    const playerName = playerSlot === 1 ? player1Name : player2Name;
    const otherCorrect =
      playerSlot === 1 ? p2State.validation.correctCells : p1State.validation.correctCells;

    setter((prev) => {
      if (prev.completed) return prev;
      const nextBoard = cloneGrid(prev.board);
      nextBoard[row][col] = value;
      const validation = validateLocalBoard(puzzleData.config, puzzleData.solution, nextBoard);

      let completed = false;
      let completionTimeMs = prev.completionTimeMs;
      if (validation.validCompleted) {
        completed = true;
        completionTimeMs = Date.now() - matchStartedAt;
        setResult({
          winnerLabel: `${playerName} Wins!`,
          reason: `First valid completion in ${(completionTimeMs / 1000).toFixed(1)}s`,
          p1Correct: playerSlot === 1 ? validation.correctCells : otherCorrect,
          p2Correct: playerSlot === 2 ? validation.correctCells : otherCorrect,
          totalCells: validation.totalCells,
          p1TimeMs: playerSlot === 1 ? completionTimeMs : p1State.completionTimeMs,
          p2TimeMs: playerSlot === 2 ? completionTimeMs : p2State.completionTimeMs,
        });
      }

      return {
        ...prev,
        undoStack: [...prev.undoStack.slice(-29), prev.board],
        board: nextBoard,
        validation,
        completed,
        completionTimeMs,
        feedbackText: validation.feedbackMessage,
      };
    });
  };

  const handleUndo = (playerSlot: 1 | 2) => {
    if (result) return;
    const setter = playerSlot === 1 ? setP1State : setP2State;
    setter((prev) => {
      if (prev.undoStack.length === 0 || prev.completed) return prev;
      const previousBoard = prev.undoStack[prev.undoStack.length - 1];
      const validation = validateLocalBoard(puzzleData.config, puzzleData.solution, previousBoard);
      return {
        ...prev,
        board: previousBoard,
        undoStack: prev.undoStack.slice(0, -1),
        validation,
        feedbackText: 'Undid last move.',
      };
    });
  };

  const handleHint = (playerSlot: 1 | 2) => {
    if (result) return;
    const setter = playerSlot === 1 ? setP1State : setP2State;
    const state = playerSlot === 1 ? p1State : p2State;
    const n = puzzleData.config.gridSize;
    let target: CellCoord | null = null;

    if (
      state.selectedCell &&
      puzzleData.config.initialGrid[state.selectedCell.row][state.selectedCell.col] === 0 &&
      state.board[state.selectedCell.row][state.selectedCell.col] !==
        puzzleData.solution[state.selectedCell.row][state.selectedCell.col]
    ) {
      target = state.selectedCell;
    } else {
      for (let r = 0; r < n && !target; r++) {
        for (let c = 0; c < n; c++) {
          if (
            puzzleData.config.initialGrid[r][c] === 0 &&
            state.board[r][c] !== puzzleData.solution[r][c]
          ) {
            target = { row: r, col: c };
            break;
          }
        }
      }
    }
    if (!target) return;
    const hintVal = puzzleData.solution[target.row][target.col];
    setter((prev) => ({ ...prev, hintsUsed: prev.hintsUsed + 1 }));
    updatePlayerCell(playerSlot, target.row, target.col, hintVal);
  };

  const handleRestartSameConfig = () => {
    const fresh = generateLocalPuzzle(gameType, gridSize, difficulty);
    setPuzzleData(fresh);
    setMatchStartedAt(Date.now());
    setElapsedSeconds(0);
    setRemainingSeconds(
      timerConfig.timerEnabled && timerConfig.durationMinutes ? timerConfig.durationMinutes * 60 : null
    );
    setP1State(createInitialPanel(fresh.config, fresh.solution));
    setP2State(createInitialPanel(fresh.config, fresh.solution));
    setResult(null);
  };

  const renderPanel = (slot: 1 | 2, name: string, state: PlayerPanelState, setState: React.Dispatch<React.SetStateAction<PlayerPanelState>>) => (
    <section className={`local-player-panel ${slot === 1 ? 'panel-left' : 'panel-right'}`}>
      <div className="panel-header">
        <div>
          <span className="slot-badge">Player {slot}</span>
          <h3>{name}</h3>
        </div>
        <div className="panel-metrics">
          <span>
            {state.validation.correctCells}/{state.validation.totalCells} correct
          </span>
          <strong>{state.validation.completionPercentage}%</strong>
        </div>
      </div>

      <div className="progress-bar-track">
        <div
          className="progress-bar-fill"
          style={{ width: `${state.validation.completionPercentage}%` }}
        />
      </div>

      <PuzzleGrid
        puzzle={puzzleData.config}
        board={state.board}
        selectedCell={state.selectedCell}
        errorCells={state.validation.errorCells}
        disabled={Boolean(result)}
        highlightPeers={settings?.highlightPeers}
        showKeyboardHints={settings?.showKeyboardHints}
        soundEnabled={settings?.soundEnabled}
        onSelectCell={(coord) => setState((prev) => ({ ...prev, selectedCell: coord }))}
        onChangeCell={(r, c, v) => updatePlayerCell(slot, r, c, v)}
      />

      <div className="panel-actions">
        <button
          type="button"
          className="btn-secondary"
          disabled={Boolean(result) || state.undoStack.length === 0}
          onClick={() => handleUndo(slot)}
        >
          <Undo2 size={15} /> Undo
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={Boolean(result)}
          onClick={() => handleHint(slot)}
        >
          <Lightbulb size={15} /> Hint ({state.hintsUsed})
        </button>
      </div>

      <div className={`validation-banner ${state.validation.errorCount > 0 ? 'has-errors' : ''}`}>
        <CheckCircle2 size={16} />
        <span>{state.feedbackText}</span>
      </div>

      {settings?.show3DMap !== false && (
        <TowerMap3D
          board={state.board}
          initialGrid={puzzleData.config.initialGrid}
          gridSize={puzzleData.config.gridSize}
          selectedCell={state.selectedCell}
          errorCells={state.validation.errorCells}
          title={`${name} — 3D Towers`}
        />
      )}
    </section>
  );

  return (
    <div className="local-multiplayer-shell">
      <div className="match-topbar">
        <div>
          <h2>Local Multiplayer — Same Device</h2>
          <span className="muted-text">
            {gameType} • {gridSize}×{gridSize} • {difficulty}
          </span>
        </div>

        <div className="match-clock-pill">
          <Clock size={18} />
          {timerConfig.timerEnabled && remainingSeconds !== null ? (
            <span>Remaining: {formatSeconds(remainingSeconds)}</span>
          ) : (
            <span>Elapsed: {formatSeconds(elapsedSeconds)} (Unlimited)</span>
          )}
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn-secondary" onClick={handleRestartSameConfig}>
            <RotateCcw size={15} /> New Shared Puzzle
          </button>
          <button type="button" className="btn-secondary" onClick={onExit}>
            Change Mode
          </button>
        </div>
      </div>

      {result && (
        <div className="winner-banner-card">
          <Trophy size={26} />
          <div>
            <h3>{result.winnerLabel}</h3>
            <p>
              {result.reason} — {player1Name}: {result.p1Correct}/{result.totalCells} | {player2Name}:{' '}
              {result.p2Correct}/{result.totalCells}
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={handleRestartSameConfig}>
            Play Again
          </button>
        </div>
      )}

      <div className="local-panels-split">
        {renderPanel(1, player1Name, p1State, setP1State)}
        {renderPanel(2, player2Name, p2State, setP2State)}
      </div>
    </div>
  );
};
