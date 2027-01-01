import React, { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Clock, Lightbulb, RotateCcw, Trophy, Undo2, User } from 'lucide-react';
import { useSolverVisualizer } from '../hooks/useSolverVisualizer';
import { multiplayerApi } from '../services/multiplayerApi';
import { solveWithBranchAndBound } from '../solvers/branch-bound';
import { CellCoord, Difficulty, GameType, PuzzlePublicConfig, TimerConfig } from '../types/multiplayer';
import {
  generateLocalPuzzle,
  LocalValidationResult,
  validateLocalBoard,
} from '../utils/puzzleLocalEngine';
import { PuzzleGrid } from './PuzzleGrid';
import { SolverVisualizerPanel } from './SolverVisualizerPanel';
import { TowerMap3D } from './TowerMap3D';

interface SingleAndAiModeProps {
  mode: 'SINGLE' | 'VS_AI';
  playerName: string;
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  timerConfig: TimerConfig;
  onExit: () => void;
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((r) => [...r]);
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SingleAndAiMode: React.FC<SingleAndAiModeProps> = ({
  mode,
  playerName,
  gameType,
  gridSize,
  difficulty,
  timerConfig,
  onExit,
}) => {
  const [puzzle, setPuzzle] = useState<{ config: PuzzlePublicConfig; solution: number[][] }>(() =>
    generateLocalPuzzle(gameType, gridSize, difficulty)
  );
  const [board, setBoard] = useState<number[][]>(() => cloneGrid(puzzle.config.initialGrid));
  const [undoStack, setUndoStack] = useState<number[][][]>([]);
  const [selectedCell, setSelectedCell] = useState<CellCoord | null>(null);
  const [validation, setValidation] = useState<LocalValidationResult>(() =>
    validateLocalBoard(puzzle.config, puzzle.solution, puzzle.config.initialGrid)
  );
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    timerConfig.timerEnabled && timerConfig.durationMinutes ? timerConfig.durationMinutes * 60 : null
  );
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [aiSolverStats, setAiSolverStats] = useState<{
    nodesExplored: number;
    prunedBranches: number;
    elapsedMs: number;
    source: 'backend' | 'local';
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Independent game clock active.');
  const [finishedBanner, setFinishedBanner] = useState<string | null>(null);

  const visualizer = useSolverVisualizer(puzzle.config);

  useEffect(() => {
    if (mode !== 'VS_AI') {
      setAiSolverStats(null);
      return;
    }
    let cancelled = false;
    void multiplayerApi
      .solveBranchBound(puzzle.config, 1)
      .then((res) => {
        if (!cancelled) {
          setAiSolverStats({
            nodesExplored: res.nodesExplored,
            prunedBranches: res.prunedBranches,
            elapsedMs: res.elapsedMs,
            source: 'backend',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          const localRes = solveWithBranchAndBound(puzzle.config);
          setAiSolverStats({
            nodesExplored: localRes.nodesExplored,
            prunedBranches: localRes.prunedBranches,
            elapsedMs: localRes.elapsedMs,
            source: 'local',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, puzzle]);

  useEffect(() => {
    if (finishedBanner) return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(elapsed);
      if (timerConfig.timerEnabled && timerConfig.durationMinutes) {
        const rem = Math.max(0, timerConfig.durationMinutes * 60 - elapsed);
        setRemainingSeconds(rem);
        if (rem <= 0) {
          setFinishedBanner(
            `Time expired! You solved ${validation.correctCells}/${validation.totalCells} cells.`
          );
        }
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [finishedBanner, startedAt, timerConfig, validation.correctCells, validation.totalCells]);

  useEffect(() => {
    if (mode !== 'VS_AI' || finishedBanner) return;
    const aiStepMs = difficulty === 'HARD' ? 2500 : difficulty === 'MEDIUM' ? 3500 : 5000;
    const total = gridSize * gridSize;
    const timer = window.setInterval(() => {
      setAiProgress((prev) => {
        const next = Math.min(total, prev + 1);
        if (next >= total) {
          setFinishedBanner('AI Opponent completed the puzzle first!');
        }
        return next;
      });
    }, aiStepMs);
    return () => window.clearInterval(timer);
  }, [mode, difficulty, gridSize, finishedBanner]);

  const applyCell = (row: number, col: number, val: number) => {
    if (finishedBanner || puzzle.config.initialGrid[row][col] !== 0) return;
    const next = cloneGrid(board);
    next[row][col] = val;
    const res = validateLocalBoard(puzzle.config, puzzle.solution, next);
    setUndoStack((prev) => [...prev.slice(-29), board]);
    setBoard(next);
    setValidation(res);
    setStatusMessage(res.feedbackMessage);
    if (res.validCompleted) {
      const secs = ((Date.now() - startedAt) / 1000).toFixed(1);
      setFinishedBanner(`${playerName} solved the puzzle in ${secs}s!`);
    }
  };

  const handleUndo = () => {
    if (finishedBanner || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setBoard(prev);
    const res = validateLocalBoard(puzzle.config, puzzle.solution, prev);
    setValidation(res);
    setStatusMessage('Undid last move.');
  };

  const handleHint = () => {
    if (finishedBanner) return;
    const n = puzzle.config.gridSize;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (puzzle.config.initialGrid[r][c] === 0 && board[r][c] !== puzzle.solution[r][c]) {
          setHintsUsed((h) => h + 1);
          applyCell(r, c, puzzle.solution[r][c]);
          return;
        }
      }
    }
  };

  const handleReset = () => {
    const fresh = generateLocalPuzzle(gameType, gridSize, difficulty);
    setPuzzle(fresh);
    setBoard(cloneGrid(fresh.config.initialGrid));
    setUndoStack([]);
    setSelectedCell(null);
    setValidation(validateLocalBoard(fresh.config, fresh.solution, fresh.config.initialGrid));
    setHintsUsed(0);
    setStartedAt(Date.now());
    setElapsedSeconds(0);
    setRemainingSeconds(
      timerConfig.timerEnabled && timerConfig.durationMinutes ? timerConfig.durationMinutes * 60 : null
    );
    setAiProgress(0);
    setFinishedBanner(null);
    setStatusMessage('New puzzle started.');
  };

  return (
    <div className="single-mode-shell">
      <div className="match-topbar">
        <div className="title-icon-row">
          {mode === 'VS_AI' ? <Bot size={20} /> : <User size={20} />}
          <div>
            <h2>{mode === 'VS_AI' ? `${playerName} vs AI` : `Single Player — ${playerName}`}</h2>
            <span className="muted-text">
              {gameType} • {gridSize}×{gridSize} • {difficulty}
            </span>
          </div>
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
          <button type="button" className="btn-secondary" onClick={handleReset}>
            <RotateCcw size={15} /> New Puzzle
          </button>
          <button type="button" className="btn-secondary" onClick={onExit}>
            Change Mode
          </button>
        </div>
      </div>

      {finishedBanner && (
        <div className="winner-banner-card">
          <Trophy size={24} />
          <div>
            <h3>{finishedBanner}</h3>
          </div>
          <button type="button" className="btn-primary" onClick={handleReset}>
            Play Again
          </button>
        </div>
      )}

      {mode === 'VS_AI' && (
        <div className="opponent-strip">
          <span>
            <Bot size={16} /> AI Opponent (Branch-and-Bound{aiSolverStats ? ` [${aiSolverStats.source}]` : ''}:{' '}
            {aiSolverStats
              ? `${aiSolverStats.nodesExplored} nodes, ${aiSolverStats.prunedBranches} pruned in ${aiSolverStats.elapsedMs}ms`
              : 'solving...'}
            ):
          </span>
          <strong>
            {aiProgress}/{gridSize * gridSize} cells ({Math.round((aiProgress * 100) / (gridSize * gridSize))}%)
          </strong>
        </div>
      )}

      <div className="single-workspace">
        <div className="board-card">
          <div className="panel-header">
            <h3>{playerName}</h3>
            <strong>{validation.completionPercentage}%</strong>
          </div>
          <PuzzleGrid
            puzzle={puzzle.config}
            board={visualizer.visualSnapshot.displayBoard ?? board}
            selectedCell={visualizer.visualSnapshot.selectedCell ?? selectedCell}
            errorCells={visualizer.visualSnapshot.isActive ? [] : validation.errorCells}
            disabled={Boolean(finishedBanner) || visualizer.visualSnapshot.isActive}
            solverActive={visualizer.visualSnapshot.isActive}
            solverCellStates={visualizer.visualSnapshot.cellStates}
            solverCandidateMasks={visualizer.visualSnapshot.candidateMasks}
            eliminatedCandidates={visualizer.visualSnapshot.eliminatedCandidates}
            onSelectCell={setSelectedCell}
            onChangeCell={applyCell}
          />
          <div className="panel-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={Boolean(finishedBanner) || visualizer.visualSnapshot.isActive || undoStack.length === 0}
              onClick={handleUndo}
            >
              <Undo2 size={15} /> Undo
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={Boolean(finishedBanner) || visualizer.visualSnapshot.isActive}
              onClick={handleHint}
            >
              <Lightbulb size={15} /> Hint ({hintsUsed})
            </button>
          </div>
          <div className={`validation-banner ${validation.errorCount > 0 ? 'has-errors' : ''}`}>
            <CheckCircle2 size={16} />
            <span>
              {visualizer.visualSnapshot.isActive
                ? 'Solver playback active — click Reset in the Solver Visualizer to resume manual play.'
                : statusMessage}
            </span>
          </div>
        </div>

        <TowerMap3D
          board={visualizer.visualSnapshot.displayBoard ?? board}
          initialGrid={puzzle.config.initialGrid}
          gridSize={puzzle.config.gridSize}
          selectedCell={visualizer.visualSnapshot.selectedCell ?? selectedCell}
          errorCells={visualizer.visualSnapshot.isActive ? [] : validation.errorCells}
          title="Your 3D Building Map"
        />
      </div>

      <SolverVisualizerPanel
        algorithm={visualizer.algorithm}
        status={visualizer.status}
        speedMs={visualizer.speedMs}
        showCandidates={visualizer.showCandidates}
        errorMsg={visualizer.errorMsg}
        btTrace={visualizer.btTrace}
        bnbTrace={visualizer.bnbTrace}
        comparison={visualizer.comparison}
        comparing={visualizer.comparing}
        visualSnapshot={visualizer.visualSnapshot}
        onSelectAlgorithm={visualizer.selectAlgorithm}
        onSetSpeedMs={visualizer.setSpeedMs}
        onToggleCandidates={visualizer.setShowCandidates}
        onStart={() => void visualizer.start()}
        onPause={visualizer.pause}
        onResume={visualizer.resume}
        onNextStep={() => void visualizer.nextStep()}
        onPrevStep={visualizer.prevStep}
        onReset={visualizer.reset}
        onCompare={() => void visualizer.runComparison()}
      />
    </div>
  );
};
