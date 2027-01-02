import {
  BacktrackingTraceAction,
  BacktrackingTraceResponse,
  BacktrackingTraceStep,
  CageDto,
  PuzzlePublicConfig,
} from '../types/multiplayer';
import { countVisible, countVisibleReversed } from '../utils/puzzleLocalEngine';

export interface BacktrackingSolveResult {
  solved: boolean;
  board: number[][] | null;
  nodesVisited: number;
  elapsedMs: number;
}

// Checks whether a cage satisfies its target based on the filled cells.
function checkCagePartialOrFull(board: number[][], cage: CageDto): boolean {
  let filled = 0;
  let sum = 0;
  let prod = 1;
  const vals: number[] = [];

  // Collect values from the cells belonging to the current cage.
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

// Solves the puzzle using backtracking and returns the final result.
export function solveWithBacktracking(config: PuzzlePublicConfig): BacktrackingSolveResult {
  const trace = solveBacktrackingWithTrace(config, 0);
  return {
    solved: trace.solved,
    board: trace.board,
    nodesVisited: trace.nodesVisited,
    elapsedMs: trace.elapsedMs,
  };
}

export function solveBacktrackingWithTrace(
  config: PuzzlePublicConfig,
  maxTraceSteps = 1500
): BacktrackingTraceResponse {
  const start = performance.now();

  // Limits the number of recorded steps to avoid creating a very large trace.
  const cap = maxTraceSteps > 0 ? Math.min(maxTraceSteps, 5000) : 0;
  const n = config.gridSize;
  const totalCells = n * n;

  // Creates a working copy of the initial puzzle without modifying the original.
  const board: number[][] = config.initialGrid.map((r) => [...r]);
  const fixed: boolean[][] = config.initialGrid.map((r) => r.map((v) => v > 0));

  // Bit masks track the numbers already used in each row and column.
  const rowUsed = new Array<number>(n).fill(0);
  const colUsed = new Array<number>(n).fill(0);
  const rowFilled = new Array<number>(n).fill(0);
  const colFilled = new Array<number>(n).fill(0);

  // Stores the cage information for each cell.
  const cageByCell: (CageDto | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
  const steps: BacktrackingTraceStep[] = [];
  let traceTruncated = false;
  let nextNodeId = 1;
  let lastAcceptedNodeId = 0;
  let lastDepth = 0;

  // Records each action performed during the backtracking process.
  const record = (
    action: BacktrackingTraceAction,
    row: number,
    col: number,
    value: number,
    reason: string,
    eventType: string,
    methodName: string,
    lineNumber: number,
    nodeId: number | null,
    parentNodeId: number | null,
    depth: number,
    branchStatus: string
  ) => {
    if (cap <= 0) return;
    if (steps.length >= cap) {
      traceTruncated = true;
      return;
    }

    // Saves the current board state along with the action details.
    steps.push({
      stepIndex: steps.length,
      action,
      row,
      col,
      value,
      reason,
      boardSnapshot: board.map((r) => [...r]),
      eventType,
      methodName,
      lineNumber,
      nodeId,
      parentNodeId,
      depth,
      branchStatus,
    });
  };

  // Maps every cage to its corresponding grid cells.
  if (config.cages) {
    for (const cage of config.cages) {
      for (const cell of cage.cells) {
        cageByCell[cell.row][cell.col] = cage;
      }
    }
  }

  // Checks whether the initially provided numbers are valid.
  let initialValid = true;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = board[r][c];
      if (v > 0) {
        const bit = 1 << v;
        if ((rowUsed[r] & bit) !== 0 || (colUsed[c] & bit) !== 0) {
          initialValid = false;
        }
        rowUsed[r] |= bit;
        colUsed[c] |= bit;
        rowFilled[r]++;
        colFilled[c]++;
      }
    }
  }

  let nodesVisited = 0;

  // Checks cage and tower constraints after placing a candidate value.
  const consistencyReason = (r: number, c: number): { message: string; methodName: string; lineNumber: number } | null => {
    const cage = cageByCell[r][c];
    if ((config.gameType === 'KEEN' || config.gameType === 'COMBINED') && cage) {
      if (!checkCagePartialOrFull(board, cage)) {
        return {
          message: `violates cage target ${cage.target} (${cage.operation}).`,
          methodName: 'checkCagePartialOrFull',
          lineNumber: 253,
        };
      }
    }
    if ((config.gameType === 'TOWERS' || config.gameType === 'COMBINED') && config.towerClues) {
      const clues = config.towerClues;
      if (rowFilled[r] === n) {
        if (clues.left[r] > 0 && countVisible(board[r]) !== clues.left[r]) {
          return {
            message: `row ${r + 1} fails left tower clue ${clues.left[r]}.`,
            methodName: 'checkLocalConsistencyReason',
            lineNumber: 214,
          };
        }
        if (clues.right[r] > 0 && countVisibleReversed(board[r]) !== clues.right[r]) {
          return {
            message: `row ${r + 1} fails right tower clue ${clues.right[r]}.`,
            methodName: 'checkLocalConsistencyReason',
            lineNumber: 214,
          };
        }
      }
      if (colFilled[c] === n) {
        const col = board.map((row) => row[c]);
        if (clues.top[c] > 0 && countVisible(col) !== clues.top[c]) {
          return {
            message: `column ${c + 1} fails top tower clue ${clues.top[c]}.`,
            methodName: 'checkLocalConsistencyReason',
            lineNumber: 214,
          };
        }
        if (clues.bottom[c] > 0 && countVisibleReversed(col) !== clues.bottom[c]) {
          return {
            message: `column ${c + 1} fails bottom tower clue ${clues.bottom[c]}.`,
            methodName: 'checkLocalConsistencyReason',
            lineNumber: 214,
          };
        }
      }
    }
    return null;
  };

  // Recursive function that tries possible values and backtracks when needed.
  const backtrack = (idx: number, parentNodeId: number, depth: number): boolean => {
    // Reaching the last cell means the puzzle has been solved.
    if (idx === totalCells) return true;

    const r = Math.floor(idx / n);
    const c = idx % n;

    // Skip cells that already contain fixed values.
    if (fixed[r][c]) return backtrack(idx + 1, parentNodeId, depth);

    record(
      'TEST_CANDIDATE',
      r,
      c,
      0,
      `Row-major traversal selected cell [${r + 1}][${c + 1}]. Generating candidates 1..${n}.`,
      'CELL_SELECTED',
      'backtrack',
      117,
      parentNodeId,
      null,
      depth,
      'EXPLORING'
    );

    // Combines row and column masks to find unavailable values.
    const usedMask = rowUsed[r] | colUsed[c];
    for (let v = 1; v <= n; v++) {
      const bit = 1 << v;
      if ((usedMask & bit) !== 0) continue;

      const childNodeId = nextNodeId++;
      const childDepth = depth + 1;
      nodesVisited++;

      // Temporarily places a candidate in the current cell.
      board[r][c] = v;
      rowUsed[r] |= bit;
      colUsed[c] |= bit;
      rowFilled[r]++;
      colFilled[c]++;

      record(
        'TEST_CANDIDATE',
        r,
        c,
        v,
        `Trying candidate ${v} at cell [${r + 1}][${c + 1}].`,
        'CANDIDATE_TRIED',
        'place',
        380,
        childNodeId,
        parentNodeId,
        childDepth,
        'EXPLORING'
      );

      const violation = consistencyReason(r, c);
      if (violation === null) {
        lastAcceptedNodeId = childNodeId;
        lastDepth = childDepth;

        // If the candidate is valid, continue searching deeper using DFS.
        record(
          'PLACE_ACCEPTED',
          r,
          c,
          v,
          `All constraints satisfied for ${v} at [${r + 1}][${c + 1}]. Recursing deeper (DFS).`,
          'VALUE_PLACED',
          'backtrack',
          147,
          childNodeId,
          parentNodeId,
          childDepth,
          'VALID_CANDIDATE'
        );

        if (backtrack(idx + 1, childNodeId, childDepth)) {
          return true;
        }

        // Removes the candidate if the deeper recursive branch fails.
        board[r][c] = 0;
        rowUsed[r] &= ~bit;
        colUsed[c] &= ~bit;
        rowFilled[r]--;
        colFilled[c]--;

        record(
          'BACKTRACK_REMOVE',
          r,
          c,
          v,
          `Deeper branch failed. Backtracking: removed ${v} from [${r + 1}][${c + 1}].`,
          'BACKTRACK',
          'remove',
          389,
          childNodeId,
          parentNodeId,
          childDepth,
          'BACKTRACKED'
        );
      } else {
        // Rejects candidates that violate the puzzle constraints.
        record(
          'REJECT_CONSTRAINT',
          r,
          c,
          v,
          `Rejected candidate ${v} at [${r + 1}][${c + 1}]: ${violation.message}`,
          'CONSTRAINT_CHECKED',
          violation.methodName,
          violation.lineNumber,
          childNodeId,
          parentNodeId,
          childDepth,
          'REJECTED'
        );

        // Resets the cell and updates row and column tracking.
        board[r][c] = 0;
        rowUsed[r] &= ~bit;
        colUsed[c] &= ~bit;
        rowFilled[r]--;
        colFilled[c]--;
      }
    }
    return false;
  };

  // Creates the root node and starts the recursive backtracking search.
  record(
    'TEST_CANDIDATE',
    -1,
    -1,
    0,
    'Initialized Root node. Starting row-major DFS backtracking traversal.',
    'ROOT_INIT',
    'backtrack',
    113,
    0,
    null,
    0,
    'EXPLORING'
  );

  const solved = initialValid && backtrack(0, 0, 0);

  // Records the successful completion of the puzzle.
  if (solved) {
    record(
      'SOLUTION_FOUND',
      -1,
      -1,
      0,
      'Backtracking found a valid complete solution!',
      'SOLUTION_FOUND',
      'backtrack',
      92,
      lastAcceptedNodeId,
      null,
      lastDepth,
      'SOLUTION_PATH'
    );
  }

  return {
    solved,
    board: solved ? board : null,
    nodesVisited,
    elapsedMs: Number((performance.now() - start).toFixed(2)),
    traceTruncated,
    steps,
  };
}
