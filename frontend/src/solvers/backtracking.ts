import { CageDto, PuzzlePublicConfig } from '../types/multiplayer';
import { countVisible, countVisibleReversed } from '../utils/puzzleLocalEngine';

export interface BacktrackingSolveResult {
  solved: boolean;
  board: number[][] | null;
  nodesVisited: number;
  elapsedMs: number;
}

function checkCagePartialOrFull(board: number[][], cage: CageDto): boolean {
  let filled = 0;
  let sum = 0;
  let prod = 1;
  const vals: number[] = [];

  for (const cell of cage.cells) {
    const v = board[cell.row][cell.col];
    if (v > 0) {
      filled++;
      sum += v;
      prod *= v;
      vals.push(v);
    }
  }

  const complete = filled === cage.cells.length;
  switch (cage.operation) {
    case 'NONE':
      return !complete || vals[0] === cage.target;
    case 'ADD':
      return complete ? sum === cage.target : sum < cage.target;
    case 'MUL':
      return complete ? prod === cage.target : cage.target % prod === 0;
    case 'SUB':
      return !complete || Math.abs(vals[0] - vals[1]) === cage.target;
    case 'DIV': {
      if (!complete) return true;
      const max = Math.max(vals[0], vals[1]);
      const min = Math.min(vals[0], vals[1]);
      return min !== 0 && max % min === 0 && max / min === cage.target;
    }
  }
}

export function solveWithBacktracking(config: PuzzlePublicConfig): BacktrackingSolveResult {
  const start = performance.now();
  const n = config.gridSize;
  const totalCells = n * n;
  const board: number[][] = config.initialGrid.map((r) => [...r]);
  const fixed: boolean[][] = config.initialGrid.map((r) => r.map((v) => v > 0));
  const rowUsed = new Array<number>(n).fill(0);
  const colUsed = new Array<number>(n).fill(0);
  const rowFilled = new Array<number>(n).fill(0);
  const colFilled = new Array<number>(n).fill(0);
  const cageByCell: (CageDto | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));

  if (config.cages) {
    for (const cage of config.cages) {
      for (const cell of cage.cells) {
        cageByCell[cell.row][cell.col] = cage;
      }
    }
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = board[r][c];
      if (v > 0) {
        rowUsed[r] |= 1 << v;
        colUsed[c] |= 1 << v;
        rowFilled[r]++;
        colFilled[c]++;
      }
    }
  }

  let nodesVisited = 0;

  const isConsistent = (r: number, c: number): boolean => {
    const cage = cageByCell[r][c];
    if ((config.gameType === 'KEEN' || config.gameType === 'COMBINED') && cage) {
      if (!checkCagePartialOrFull(board, cage)) return false;
    }
    if ((config.gameType === 'TOWERS' || config.gameType === 'COMBINED') && config.towerClues) {
      const clues = config.towerClues;
      if (rowFilled[r] === n) {
        if (clues.left[r] > 0 && countVisible(board[r]) !== clues.left[r]) return false;
        if (clues.right[r] > 0 && countVisibleReversed(board[r]) !== clues.right[r]) return false;
      }
      if (colFilled[c] === n) {
        const col = board.map((row) => row[c]);
        if (clues.top[c] > 0 && countVisible(col) !== clues.top[c]) return false;
        if (clues.bottom[c] > 0 && countVisibleReversed(col) !== clues.bottom[c]) return false;
      }
    }
    return true;
  };

  const backtrack = (idx: number): boolean => {
    if (idx === totalCells) return true;
    const r = Math.floor(idx / n);
    const c = idx % n;
    if (fixed[r][c]) return backtrack(idx + 1);

    const usedMask = rowUsed[r] | colUsed[c];
    for (let v = 1; v <= n; v++) {
      const bit = 1 << v;
      if ((usedMask & bit) !== 0) continue;

      nodesVisited++;
      board[r][c] = v;
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      rowFilled[r]++;
      colFilled[c]++;

      if (isConsistent(r, c) && backtrack(idx + 1)) {
        return true;
      }

      board[r][c] = 0;
      rowUsed[r] &= ~bit;
      colUsed[c] &= ~bit;
      rowFilled[r]--;
      colFilled[c]--;
    }
    return false;
  };

  const solved = backtrack(0);
  return {
    solved,
    board: solved ? board : null,
    nodesVisited,
    elapsedMs: Number((performance.now() - start).toFixed(2)),
  };
}
