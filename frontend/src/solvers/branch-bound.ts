import { CageDto, PuzzlePublicConfig, TowerCluesDto } from '../types/multiplayer';
import { countVisible, countVisibleReversed } from '../utils/puzzleLocalEngine';

export interface PlacementStep {
  row: number;
  col: number;
  value: number;
}

export interface BranchBoundSolveResult {
  solved: boolean;
  board: number[][] | null;
  steps: PlacementStep[];
  nodesExplored: number;
  prunedBranches: number;
  elapsedMs: number;
}

function bitCount(x: number): number {
  let count = 0;
  let v = x;
  while (v !== 0) {
    v &= v - 1;
    count++;
  }
  return count;
}

function trailingZeros(x: number): number {
  let idx = 0;
  let v = x;
  while ((v & 1) === 0 && v !== 0) {
    v >>= 1;
    idx++;
  }
  return idx;
}

function applyCageBounds(board: number[][], domains: number[][], cage: CageDto, n: number): -1 | 0 | 1 {
  const empty: { row: number; col: number }[] = [];
  let assignedSum = 0;
  let assignedProd = 1;
  const assignedVals: number[] = [];

  for (const cell of cage.cells) {
    const val = board[cell.row][cell.col];
    if (val > 0) {
      assignedSum += val;
      assignedProd *= val;
      assignedVals.push(val);
    } else {
      empty.push(cell);
    }
  }

  const target = cage.target;
  const op = cage.operation;

  if (empty.length === 0) {
    switch (op) {
      case 'NONE':
        return assignedVals[0] === target ? 0 : -1;
      case 'ADD':
        return assignedSum === target ? 0 : -1;
      case 'MUL':
        return assignedProd === target ? 0 : -1;
      case 'SUB':
        return Math.abs(assignedVals[0] - assignedVals[1]) === target ? 0 : -1;
      case 'DIV': {
        const max = Math.max(assignedVals[0], assignedVals[1]);
        const min = Math.min(assignedVals[0], assignedVals[1]);
        return min !== 0 && max % min === 0 && max / min === target ? 0 : -1;
      }
    }
  }

  const remCount = empty.length;
  let narrowed = false;

  if (op === 'NONE' && remCount === 1) {
    const c = empty[0];
    const needBit = 1 << target;
    if ((domains[c.row][c.col] & needBit) === 0) return -1;
    if (domains[c.row][c.col] !== needBit) {
      domains[c.row][c.col] = needBit;
      narrowed = true;
    }
    return narrowed ? 1 : 0;
  }

  if (op === 'ADD') {
    const minBound = assignedSum + remCount;
    const maxBound = assignedSum + remCount * n;
    if (target < minBound || target > maxBound) return -1;

    const minOther = remCount - 1;
    const maxOther = (remCount - 1) * n;
    for (const c of empty) {
      const mask = domains[c.row][c.col];
      let newMask = 0;
      for (let v = 1; v <= n; v++) {
        if ((mask & (1 << v)) === 0) continue;
        const lo = assignedSum + v + minOther;
        const hi = assignedSum + v + maxOther;
        if (target >= lo && target <= hi) newMask |= 1 << v;
      }
      if (newMask === 0) return -1;
      if (newMask !== mask) {
        domains[c.row][c.col] = newMask;
        narrowed = true;
      }
    }
  } else if (op === 'MUL') {
    if (target % assignedProd !== 0) return -1;
    const remTarget = target / assignedProd;
    const maxRemProd = Math.pow(n, remCount);
    if (remTarget > maxRemProd) return -1;

    for (const c of empty) {
      const mask = domains[c.row][c.col];
      let newMask = 0;
      for (let v = 1; v <= n; v++) {
        if ((mask & (1 << v)) !== 0 && remTarget % v === 0) newMask |= 1 << v;
      }
      if (newMask === 0) return -1;
      if (newMask !== mask) {
        domains[c.row][c.col] = newMask;
        narrowed = true;
      }
    }
  } else if ((op === 'SUB' || op === 'DIV') && cage.cells.length === 2 && remCount === 1) {
    const fixedVal = assignedVals[0];
    const c = empty[0];
    const mask = domains[c.row][c.col];
    let newMask = 0;
    for (let v = 1; v <= n; v++) {
      if ((mask & (1 << v)) === 0) continue;
      const ok =
        op === 'SUB'
          ? Math.abs(fixedVal - v) === target
          : Math.max(fixedVal, v) % Math.min(fixedVal, v) === 0 &&
            Math.max(fixedVal, v) / Math.min(fixedVal, v) === target;
      if (ok) newMask |= 1 << v;
    }
    if (newMask === 0) return -1;
    if (newMask !== mask) {
      domains[c.row][c.col] = newMask;
      narrowed = true;
    }
  }

  return narrowed ? 1 : 0;
}

function checkDirectedPrefixBound(line: number[], n: number, clue: number, forward: boolean): boolean {
  let prefixVisible = 0;
  let maxPrefix = 0;
  let remainingSlots = 0;
  let hitEmpty = false;

  for (let step = 0; step < n; step++) {
    const idx = forward ? step : n - 1 - step;
    const v = line[idx];
    if (!hitEmpty && v > 0) {
      if (v > maxPrefix) {
        maxPrefix = v;
        prefixVisible++;
      }
    } else {
      hitEmpty = true;
      remainingSlots++;
    }
  }

  const minPossible = prefixVisible + (maxPrefix < n ? 1 : 0);
  if (clue < minPossible) return false;
  const maxPossible = prefixVisible + Math.min(remainingSlots, n - maxPrefix);
  return clue <= maxPossible;
}

function checkTowerBounds(board: number[][], n: number, clues: TowerCluesDto): boolean {
  for (let r = 0; r < n; r++) {
    const row = board[r];
    const full = row.every((v) => v > 0);
    if (full) {
      if (clues.left[r] > 0 && countVisible(row) !== clues.left[r]) return false;
      if (clues.right[r] > 0 && countVisibleReversed(row) !== clues.right[r]) return false;
    } else {
      if (clues.left[r] > 0 && !checkDirectedPrefixBound(row, n, clues.left[r], true)) return false;
      if (clues.right[r] > 0 && !checkDirectedPrefixBound(row, n, clues.right[r], false)) return false;
    }
  }

  for (let c = 0; c < n; c++) {
    const col = board.map((r) => r[c]);
    const full = col.every((v) => v > 0);
    if (full) {
      if (clues.top[c] > 0 && countVisible(col) !== clues.top[c]) return false;
      if (clues.bottom[c] > 0 && countVisibleReversed(col) !== clues.bottom[c]) return false;
    } else {
      if (clues.top[c] > 0 && !checkDirectedPrefixBound(col, n, clues.top[c], true)) return false;
      if (clues.bottom[c] > 0 && !checkDirectedPrefixBound(col, n, clues.bottom[c], false)) return false;
    }
  }
  return true;
}

export function solveWithBranchAndBound(config: PuzzlePublicConfig): BranchBoundSolveResult {
  const start = performance.now();
  const n = config.gridSize;
  const fullMask = ((1 << n) - 1) << 1;

  const board = config.initialGrid.map((r) => [...r]);
  const domains = config.initialGrid.map((r) => r.map((v) => (v > 0 ? 1 << v : fullMask)));

  let nodesExplored = 0;
  let prunedBranches = 0;
  const steps: PlacementStep[] = [];

  const propagate = (b: number[][], d: number[][]): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (b[r][c] > 0) {
            const bit = 1 << b[r][c];
            for (let k = 0; k < n; k++) {
              if (k !== c) {
                if (b[r][k] === b[r][c]) return false;
                if ((d[r][k] & bit) !== 0) {
                  d[r][k] &= ~bit;
                  if (d[r][k] === 0) return false;
                  changed = true;
                }
              }
              if (k !== r) {
                if (b[k][c] === b[r][c]) return false;
                if ((d[k][c] & bit) !== 0) {
                  d[k][c] &= ~bit;
                  if (d[k][c] === 0) return false;
                  changed = true;
                }
              }
            }
          } else if (bitCount(d[r][c]) === 1) {
            b[r][c] = trailingZeros(d[r][c]);
            changed = true;
          }
        }
      }

      if ((config.gameType === 'KEEN' || config.gameType === 'COMBINED') && config.cages) {
        for (const cage of config.cages) {
          const res = applyCageBounds(b, d, cage, n);
          if (res < 0) return false;
          if (res > 0) changed = true;
        }
      }

      if ((config.gameType === 'TOWERS' || config.gameType === 'COMBINED') && config.towerClues) {
        if (!checkTowerBounds(b, n, config.towerClues)) return false;
      }
    }
    return true;
  };

  const search = (b: number[][], d: number[][]): boolean => {
    if (!propagate(b, d)) {
      prunedBranches++;
      return false;
    }

    let bestR = -1;
    let bestC = -1;
    let bestCount = Infinity;

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (b[r][c] === 0) {
          const cnt = bitCount(d[r][c]);
          if (cnt === 0) {
            prunedBranches++;
            return false;
          }
          if (cnt < bestCount) {
            bestCount = cnt;
            bestR = r;
            bestC = c;
          }
        }
      }
    }

    if (bestR === -1) return true;

    const mask = d[bestR][bestC];
    for (let v = 1; v <= n; v++) {
      if ((mask & (1 << v)) === 0) continue;
      nodesExplored++;
      const nb = b.map((row) => [...row]);
      const nd = d.map((row) => [...row]);
      nb[bestR][bestC] = v;
      nd[bestR][bestC] = 1 << v;
      steps.push({ row: bestR, col: bestC, value: v });

      if (search(nb, nd)) {
        for (let r = 0; r < n; r++) b[r] = nb[r];
        return true;
      }
      steps.pop();
    }
    return false;
  };

  const solved = search(board, domains);
  return {
    solved,
    board: solved ? board : null,
    steps: solved ? steps : [],
    nodesExplored,
    prunedBranches,
    elapsedMs: Number((performance.now() - start).toFixed(2)),
  };
}
