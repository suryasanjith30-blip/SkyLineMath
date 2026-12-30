import React, { useEffect } from 'react';
import { CageDto, CellCoord, PuzzlePublicConfig } from '../types/multiplayer';

interface PuzzleGridProps {
  puzzle: PuzzlePublicConfig;
  board: number[][];
  selectedCell: CellCoord | null;
  errorCells: CellCoord[];
  disabled?: boolean;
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

export const PuzzleGrid: React.FC<PuzzleGridProps> = ({
  puzzle,
  board,
  selectedCell,
  errorCells,
  disabled = false,
  onSelectCell,
  onChangeCell,
}) => {
  const n = puzzle.gridSize;
  const showTowers = (puzzle.gameType === 'TOWERS' || puzzle.gameType === 'COMBINED') && puzzle.towerClues;
  const showCages = (puzzle.gameType === 'KEEN' || puzzle.gameType === 'COMBINED') && puzzle.cages?.length > 0;

  const cageLookup = React.useMemo(() => {
    const map = new Map<string, { cage: CageDto; isLabelCell: boolean }>();
    if (!showCages) return map;
    for (const cage of puzzle.cages) {
      cage.cells.forEach((cell, idx) => {
        map.set(`${cell.row},${cell.col}`, { cage, isLabelCell: idx === 0 });
      });
    }
    return map;
  }, [puzzle.cages, showCages]);

  const errorSet = React.useMemo(() => new Set(errorCells.map((e) => `${e.row},${e.col}`)), [errorCells]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (disabled || !selectedCell) return;
      const { row, col } = selectedCell;
      if (puzzle.initialGrid[row][col] !== 0) return;

      if (e.key >= '1' && e.key <= String(n)) {
        e.preventDefault();
        onChangeCell(row, col, Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        onChangeCell(row, col, 0);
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
  }, [disabled, selectedCell, n, puzzle.initialGrid, onChangeCell, onSelectCell]);

  const getCageBorders = (r: number, c: number): React.CSSProperties => {
    if (!showCages) return {};
    const current = cageLookup.get(`${r},${c}`)?.cage.id;
    const same = (nr: number, nc: number) => cageLookup.get(`${nr},${nc}`)?.cage.id === current;
    return {
      borderTopWidth: r === 0 || !same(r - 1, c) ? '2.5px' : '1px',
      borderBottomWidth: r === n - 1 || !same(r + 1, c) ? '2.5px' : '1px',
      borderLeftWidth: c === 0 || !same(r, c - 1) ? '2.5px' : '1px',
      borderRightWidth: c === n - 1 || !same(r, c + 1) ? '2.5px' : '1px',
      borderTopColor: r === 0 || !same(r - 1, c) ? '#94a3b8' : '#334155',
      borderBottomColor: r === n - 1 || !same(r + 1, c) ? '#94a3b8' : '#334155',
      borderLeftColor: c === 0 || !same(r, c - 1) ? '#94a3b8' : '#334155',
      borderRightColor: c === n - 1 || !same(r, c + 1) ? '#94a3b8' : '#334155',
    };
  };

  return (
    <div className="puzzle-grid-wrapper">
      <div
        className="puzzle-board-frame"
        style={{
          gridTemplateColumns: showTowers
            ? `32px repeat(${n}, minmax(44px, 58px)) 32px`
            : `repeat(${n}, minmax(44px, 58px))`,
        }}
      >
        {showTowers && (
          <>
            <div className="clue-corner" />
            {puzzle.towerClues!.top.map((clue, c) => (
              <div key={`top-${c}`} className="tower-clue">
                {clue > 0 ? clue : ''}
              </div>
            ))}
            <div className="clue-corner" />
          </>
        )}

        {Array.from({ length: n }, (_, r) => (
          <React.Fragment key={`row-${r}`}>
            {showTowers && (
              <div className="tower-clue">{puzzle.towerClues!.left[r] > 0 ? puzzle.towerClues!.left[r] : ''}</div>
            )}

            {Array.from({ length: n }, (__, c) => {
              const val = board[r]?.[c] ?? 0;
              const isGiven = puzzle.initialGrid[r][c] !== 0;
              const isSelected = selectedCell?.row === r && selectedCell?.col === c;
              const isError = errorSet.has(`${r},${c}`);
              const cageMeta = cageLookup.get(`${r},${c}`);

              return (
                <button
                  key={`cell-${r}-${c}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectCell({ row: r, col: c })}
                  style={getCageBorders(r, c)}
                  className={[
                    'puzzle-cell',
                    isGiven ? 'cell-given' : '',
                    isSelected ? 'cell-selected' : '',
                    isError ? 'cell-error' : '',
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
                  <span className="cell-value">{val > 0 ? val : ''}</span>
                </button>
              );
            })}

            {showTowers && (
              <div className="tower-clue">
                {puzzle.towerClues!.right[r] > 0 ? puzzle.towerClues!.right[r] : ''}
              </div>
            )}
          </React.Fragment>
        ))}

        {showTowers && (
          <>
            <div className="clue-corner" />
            {puzzle.towerClues!.bottom.map((clue, c) => (
              <div key={`bot-${c}`} className="tower-clue">
                {clue > 0 ? clue : ''}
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
            onClick={() => selectedCell && onChangeCell(selectedCell.row, selectedCell.col, num)}
          >
            {num}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled || !selectedCell || puzzle.initialGrid[selectedCell.row][selectedCell.col] !== 0}
          className="digit-btn clear-btn"
          onClick={() => selectedCell && onChangeCell(selectedCell.row, selectedCell.col, 0)}
        >
          Clear
        </button>
      </div>
    </div>
  );
};
