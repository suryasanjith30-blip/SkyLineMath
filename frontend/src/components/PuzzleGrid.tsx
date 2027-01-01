import React, { useEffect } from 'react';
import { playTactileClick } from '../hooks/useGameSettings';
import { SolverCellVisualState } from '../hooks/useSolverVisualizer';
import { CageDto, CellCoord, PuzzlePublicConfig } from '../types/multiplayer';

interface PuzzleGridProps {
  puzzle: PuzzlePublicConfig;
  board: number[][];
  selectedCell: CellCoord | null;
  errorCells: CellCoord[];
  disabled?: boolean;
  highlightPeers?: boolean;
  showKeyboardHints?: boolean;
  soundEnabled?: boolean;
  solverActive?: boolean;
  solverCellStates?: Map<string, SolverCellVisualState>;
  solverCandidateMasks?: number[][] | null;
  eliminatedCandidates?: Map<string, number[]>;
  onSelectCell: (coord: CellCoord) => void;
  onChangeCell: (row: number, col: number, value: number) => void;
}

const OP_SYMBOL: Record<string, string> = {
  ADD: '+',
  SUB: '−',
  MUL: '×',
  DIV: '÷',
  NONE: '',
};

const SOLVER_CLASS: Record<SolverCellVisualState, string> = {
  TESTING: 'cell-solver-testing',
  ACCEPTED: 'cell-solver-accepted',
  REJECTED: 'cell-solver-rejected',
  MRV: 'cell-solver-mrv',
  PRUNED: 'cell-solver-pruned',
};

export const PuzzleGrid: React.FC<PuzzleGridProps> = ({
  puzzle,
  board,
  selectedCell,
  errorCells,
  disabled = false,
  highlightPeers = true,
  showKeyboardHints = true,
  soundEnabled = false,
  solverActive = false,
  solverCellStates,
  solverCandidateMasks,
  eliminatedCandidates,
  onSelectCell,
  onChangeCell,
}) => {
  const n = puzzle.gridSize;
  const showTowers = (puzzle.gameType === 'TOWERS' || puzzle.gameType === 'COMBINED') && puzzle.towerClues;
  const showCages = (puzzle.gameType === 'KEEN' || puzzle.gameType === 'COMBINED') && puzzle.cages?.length > 0;

  const cageLookup = React.useMemo(() => {
    const map = new Map<string, { cage: CageDto; isLabelCell: boolean; tintIdx: number }>();
    if (!showCages) return map;
    for (const cage of puzzle.cages) {
      const tintIdx = cage.id % 4;
      cage.cells.forEach((cell, idx) => {
        map.set(`${cell.row},${cell.col}`, { cage, isLabelCell: idx === 0, tintIdx });
      });
    }
    return map;
  }, [puzzle.cages, showCages]);

  const errorSet = React.useMemo(() => new Set(errorCells.map((e) => `${e.row},${e.col}`)), [errorCells]);

  const triggerChange = React.useCallback(
    (row: number, col: number, value: number) => {
      playTactileClick(soundEnabled);
      onChangeCell(row, col, value);
    },
    [soundEnabled, onChangeCell]
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (disabled || !selectedCell) return;
      const { row, col } = selectedCell;
      if (puzzle.initialGrid[row][col] !== 0) return;

      if (e.key >= '1' && e.key <= String(n)) {
        e.preventDefault();
        triggerChange(row, col, Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        triggerChange(row, col, 0);
      } else if (e.key === 'ArrowUp' && row > 0) {
        e.preventDefault();
        onSelectCell({ row: row - 1, col });
      } else if (e.key === 'ArrowDown' && row < n - 1) {
        e.preventDefault();
        onSelectCell({ row: row + 1, col });
      } else if (e.key === 'ArrowLeft' && col > 0) {
        e.preventDefault();
        onSelectCell({ row, col: col - 1 });
      } else if (e.key === 'ArrowRight' && col < n - 1) {
        e.preventDefault();
        onSelectCell({ row, col: col + 1 });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [disabled, selectedCell, n, puzzle.initialGrid, triggerChange, onSelectCell]);

  const getCageBorders = (r: number, c: number): React.CSSProperties => {
    if (!showCages) return {};
    const current = cageLookup.get(`${r},${c}`)?.cage.id;
    const same = (nr: number, nc: number) => cageLookup.get(`${nr},${nc}`)?.cage.id === current;
    return {
      borderTopWidth: r === 0 || !same(r - 1, c) ? '2px' : '1px',
      borderBottomWidth: r === n - 1 || !same(r + 1, c) ? '2px' : '1px',
      borderLeftWidth: c === 0 || !same(r, c - 1) ? '2px' : '1px',
      borderRightWidth: c === n - 1 || !same(r, c + 1) ? '2px' : '1px',
      borderTopColor: r === 0 || !same(r - 1, c) ? 'var(--cage-wall)' : 'var(--cage-inner)',
      borderBottomColor: r === n - 1 || !same(r + 1, c) ? 'var(--cage-wall)' : 'var(--cage-inner)',
      borderLeftColor: c === 0 || !same(r, c - 1) ? 'var(--cage-wall)' : 'var(--cage-inner)',
      borderRightColor: c === n - 1 || !same(r, c + 1) ? 'var(--cage-wall)' : 'var(--cage-inner)',
    };
  };

  const renderClue = (val: number) =>
    val > 0 ? <span className="tower-clue-pill">{val}</span> : null;

  return (
    <div className="puzzle-grid-wrapper">
      <div
        className="puzzle-board-frame"
        style={{
          gridTemplateColumns: showTowers
            ? `34px repeat(${n}, minmax(50px, 62px)) 34px`
            : `repeat(${n}, minmax(50px, 62px))`,
        }}
      >
        {showTowers && (
          <>
            <div className="clue-corner" />
            {puzzle.towerClues!.top.map((clue, c) => (
              <div key={`top-${c}`} className="tower-clue">
                {renderClue(clue)}
              </div>
            ))}
            <div className="clue-corner" />
          </>
        )}

        {Array.from({ length: n }, (_, r) => (
          <React.Fragment key={`row-${r}`}>
            {showTowers && (
              <div className="tower-clue">{renderClue(puzzle.towerClues!.left[r])}</div>
            )}

            {Array.from({ length: n }, (__, c) => {
              const val = board[r]?.[c] ?? 0;
              const isGiven = puzzle.initialGrid[r][c] !== 0;
              const isSelected = selectedCell?.row === r && selectedCell?.col === c;
              const isPeer =
                highlightPeers &&
                !isSelected &&
                selectedCell !== null &&
                (selectedCell.row === r || selectedCell.col === c);
              const selectedVal = selectedCell ? (board[selectedCell.row]?.[selectedCell.col] ?? 0) : 0;
              const isSameVal = highlightPeers && !isSelected && selectedVal > 0 && val === selectedVal;
              const isError = errorSet.has(`${r},${c}`);
              const cageMeta = cageLookup.get(`${r},${c}`);
              const cellKey = `${r},${c}`;
              const solverState = solverCellStates?.get(cellKey);
              const candidateMask = solverCandidateMasks?.[r]?.[c] ?? 0;
              const eliminatedList = eliminatedCandidates?.get(cellKey) ?? [];

              return (
                <button
                  key={`cell-${r}-${c}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectCell({ row: r, col: c })}
                  style={getCageBorders(r, c)}
                  className={[
                    'puzzle-cell',
                    cageMeta ? `cage-tint-${cageMeta.tintIdx}` : '',
                    isPeer ? 'cell-peer' : '',
                    isSameVal ? 'cell-same-val' : '',
                    isGiven ? 'cell-given' : '',
                    !isGiven && solverActive && val > 0 ? 'cell-solver-value' : '',
                    isSelected ? 'cell-selected' : '',
                    isError ? 'cell-error' : '',
                    solverState ? SOLVER_CLASS[solverState] : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {cageMeta?.isLabelCell && (
                    <span className="cage-label">
                      {cageMeta.cage.target}
                      {OP_SYMBOL[cageMeta.cage.operation] ?? ''}
                    </span>
                  )}

                  {val > 0 ? (
                    <span className="cell-value">{val}</span>
                  ) : solverActive && candidateMask > 0 ? (
                    <span className="cell-candidates-grid" aria-label="Candidate values">
                      {Array.from({ length: n }, (_, idx) => idx + 1).map((d) => {
                        const allowed = (candidateMask & (1 << d)) !== 0;
                        const wasEliminated = eliminatedList.includes(d);
                        if (!allowed && !wasEliminated) return null;
                        return (
                          <span
                            key={d}
                            className={wasEliminated ? 'candidate-eliminated' : 'candidate-active'}
                          >
                            {d}
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    <span className="cell-value" />
                  )}
                </button>
              );
            })}

            {showTowers && (
              <div className="tower-clue">{renderClue(puzzle.towerClues!.right[r])}</div>
            )}
          </React.Fragment>
        ))}

        {showTowers && (
          <>
            <div className="clue-corner" />
            {puzzle.towerClues!.bottom.map((clue, c) => (
              <div key={`bot-${c}`} className="tower-clue">
                {renderClue(clue)}
              </div>
            ))}
            <div className="clue-corner" />
          </>
        )}
      </div>

      <div className="digit-pad">
        {Array.from({ length: n }, (_, i) => i + 1).map((num) => (
          <button
            key={num}
            type="button"
            disabled={disabled || !selectedCell || puzzle.initialGrid[selectedCell.row][selectedCell.col] !== 0}
            className="digit-btn"
            onClick={() => selectedCell && triggerChange(selectedCell.row, selectedCell.col, num)}
          >
            {num}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || !selectedCell || puzzle.initialGrid[selectedCell.row][selectedCell.col] !== 0}
          className="digit-btn clear-btn"
          onClick={() => selectedCell && triggerChange(selectedCell.row, selectedCell.col, 0)}
        >
          Clear
        </button>
      </div>
      {showKeyboardHints && (
        <span className="keyboard-hint">
          Tip: Click any cell and type 1–{n}, Backspace to clear, or Arrow keys to navigate.
        </span>
      )}
    </div>
  );
};
