import {
  BoundSource,
  BranchBoundTraceAction,
  BranchBoundTraceResponse,
  BranchBoundTraceStep,
  CageDto,
  EliminatedCandidateDto,
  PuzzlePublicConfig,
  TowerCluesDto,
} from '../types/multiplayer';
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
  const trace = solveBranchBoundWithTrace(config, 0);
  return {
    solved: trace.solved,
    board: trace.board,
    steps: trace.solutionPath,
    nodesExplored: trace.nodesExplored,
    prunedBranches: trace.prunedBranches,
    elapsedMs: trace.elapsedMs,
  };
}

function maskToValues(mask: number, n: number): number[] {
  const vals: number[] = [];
  for (let v = 1; v <= n; v++) {
    if ((mask & (1 << v)) !== 0) vals.push(v);
  }
  return vals;
}

function diffMasks(before: number[][], after: number[][], n: number, source: BoundSource): EliminatedCandidateDto[] {
  const out: EliminatedCandidateDto[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const removed = before[r][c] & ~after[r][c];
      if (removed !== 0) {
        out.push({ row: r, col: c, values: maskToValues(removed, n), source });
      }
    }
  }
  return out;
}

export function solveBranchBoundWithTrace(
  config: PuzzlePublicConfig,
  maxTraceSteps = 1500
): BranchBoundTraceResponse {
  const start = performance.now();
  const cap = maxTraceSteps > 0 ? Math.min(maxTraceSteps, 5000) : 0;
  const n = config.gridSize;
  const fullMask = ((1 << n) - 1) << 1;

  const board = config.initialGrid.map((r) => [...r]);
  const domains = config.initialGrid.map((r) => r.map((v) => (v > 0 ? 1 << v : fullMask)));

  let nodesExplored = 0;
  let prunedBranches = 0;
  let traceTruncated = false;
  let nextNodeId = 1;
  let lastSolvedNodeId = 0;
  let lastSolvedDepth = 0;
  const steps: PlacementStep[] = [];
  const traceSteps: BranchBoundTraceStep[] = [];

  const record = (
    action: BranchBoundTraceAction,
    row: number,
    col: number,
    value: number,
    source: BoundSource,
    eliminated: EliminatedCandidateDto[],
    reason: string,
    b: number[][],
    d: number[][],
    eventType = String(action),
    methodName = 'propagateAndSearch',
    lineNumber = 192,
    nodeId: number | null = 0,
    parentNodeId: number | null = null,
    depth = 0,
    branchStatus = 'EXPLORING',
    currentDomain: number[] = [],
    previousDomain: number[] = []
  ) => {
    if (cap <= 0) return;
    if (traceSteps.length >= cap) {
      traceTruncated = true;
      return;
    }
    traceSteps.push({
      stepIndex: traceSteps.length,
      action,
      row,
      col,
      value,
      source,
      eliminated,
      reason,
      boardSnapshot: b.map((r) => [...r]),
      domainsSnapshot: d.map((r) => [...r]),
      eventType,
      methodName,
      lineNumber,
      nodeId,
      parentNodeId,
      depth,
      branchStatus,
      currentDomain,
      previousDomain,
    });
  };

  interface NodeCursor {
    nodeId: number;
    parentNodeId: number | null;
    depth: number;
  }

  const propagate = (b: number[][], d: number[][], cursor: NodeCursor): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      const beforeLatin = cap > 0 ? d.map((r) => [...r]) : null;
      let latinNarrowed = false;

      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (b[r][c] > 0) {
            const bit = 1 << b[r][c];
            for (let k = 0; k < n; k++) {
              if (k !== c) {
                if (b[r][k] === b[r][c]) {
                  if (beforeLatin) {
                    record(
                      'PRUNE_BOUND',
                      r,
                      k,
                      b[r][c],
                      'LATIN_ROW_COL',
                      [],
                      `Pruned branch: duplicate ${b[r][c]} in row ${r + 1}.`,
                      b,
                      d,
                      'BRANCH_PRUNED',
                      'propagateBounds',
                      297,
                      cursor.nodeId,
                      cursor.parentNodeId,
                      cursor.depth,
                      'PRUNED'
                    );
                  }
                  return false;
                }
                if ((d[r][k] & bit) !== 0) {
                  d[r][k] &= ~bit;
                  latinNarrowed = true;
                  changed = true;
                  if (d[r][k] === 0) {
                    if (beforeLatin) {
                      record(
                        'PRUNE_BOUND',
                        r,
                        k,
                        0,
                        'LATIN_ROW_COL',
                        diffMasks(beforeLatin, d, n, 'LATIN_ROW_COL'),
                        `Pruned branch: [${r + 1}][${k + 1}] domain wiped out by row Latin constraint.`,
                        b,
                        d,
                        'BRANCH_PRUNED',
                        'propagateBounds',
                        297,
                        cursor.nodeId,
                        cursor.parentNodeId,
                        cursor.depth,
                        'PRUNED',
                        [],
                        [b[r][c]]
                      );
                    }
                    return false;
                  }
                }
              }
              if (k !== r) {
                if (b[k][c] === b[r][c]) {
                  if (beforeLatin) {
                    record(
                      'PRUNE_BOUND',
                      k,
                      c,
                      b[r][c],
                      'LATIN_ROW_COL',
                      [],
                      `Pruned branch: duplicate ${b[r][c]} in column ${c + 1}.`,
                      b,
                      d,
                      'BRANCH_PRUNED',
                      'propagateBounds',
                      297,
                      cursor.nodeId,
                      cursor.parentNodeId,
                      cursor.depth,
                      'PRUNED'
                    );
                  }
                  return false;
                }
                if ((d[k][c] & bit) !== 0) {
                  d[k][c] &= ~bit;
                  latinNarrowed = true;
                  changed = true;
                  if (d[k][c] === 0) {
                    if (beforeLatin) {
                      record(
                        'PRUNE_BOUND',
                        k,
                        c,
                        0,
                        'LATIN_ROW_COL',
                        diffMasks(beforeLatin, d, n, 'LATIN_ROW_COL'),
                        `Pruned branch: [${k + 1}][${c + 1}] domain wiped out by column Latin constraint.`,
                        b,
                        d,
                        'BRANCH_PRUNED',
                        'propagateBounds',
                        297,
                        cursor.nodeId,
                        cursor.parentNodeId,
                        cursor.depth,
                        'PRUNED',
                        [],
                        [b[r][c]]
                      );
                    }
                    return false;
                  }
                }
              }
            }
          } else if (bitCount(d[r][c]) === 1) {
            const forced = trailingZeros(d[r][c]);
            b[r][c] = forced;
            changed = true;
            if (cap > 0) {
              const unitNodeId = nextNodeId++;
              const parent = cursor.nodeId;
              const nextDepth = cursor.depth + 1;
              cursor.parentNodeId = parent;
              cursor.nodeId = unitNodeId;
              cursor.depth = nextDepth;
              record(
                'DOMAIN_REDUCTION',
                r,
                c,
                forced,
                'NAKED_SINGLE',
                [],
                `Unit propagation forced naked single ${forced} at [${r + 1}][${c + 1}].`,
                b,
                d,
                'VALUE_ASSIGNED',
                'propagateBounds',
                340,
                unitNodeId,
                parent,
                nextDepth,
                'VALID_CANDIDATE',
                [forced],
                [forced]
              );
            }
          }
        }
      }

      if (latinNarrowed && beforeLatin) {
        const elims = diffMasks(beforeLatin, d, n, 'LATIN_ROW_COL');
        if (elims.length > 0) {
          record(
            'DOMAIN_REDUCTION',
            elims[0].row,
            elims[0].col,
            0,
            'LATIN_ROW_COL',
            elims,
            `Latin row/column uniqueness eliminated candidates across ${elims.length} cell(s).`,
            b,
            d,
            'CANDIDATE_ELIMINATED',
            'propagateBounds',
            297,
            cursor.nodeId,
            cursor.parentNodeId,
            cursor.depth,
            'VALID_CANDIDATE'
          );
        }
      }

      if ((config.gameType === 'KEEN' || config.gameType === 'COMBINED') && config.cages) {
        for (const cage of config.cages) {
          const beforeCage = cap > 0 ? d.map((r) => [...r]) : null;
          const res = applyCageBounds(b, d, cage, n);
          if (res < 0) {
            if (beforeCage) {
              record(
                'PRUNE_BOUND',
                cage.cells[0]?.row ?? -1,
                cage.cells[0]?.col ?? -1,
                0,
                'CAGE_BOUND',
                diffMasks(beforeCage, d, n, 'CAGE_BOUND'),
                `Pruned by cage #${cage.id} (${cage.target} ${cage.operation}) bound.`,
                b,
                d,
                'BRANCH_PRUNED',
                'applyCageBounds',
                cage.operation === 'MUL' ? 507 : cage.operation === 'ADD' ? 471 : 390,
                cursor.nodeId,
                cursor.parentNodeId,
                cursor.depth,
                'PRUNED'
              );
            }
            return false;
          }
          if (res > 0) {
            changed = true;
            if (beforeCage) {
              const elims = diffMasks(beforeCage, d, n, 'CAGE_BOUND');
              if (elims.length > 0) {
                record(
                  'DOMAIN_REDUCTION',
                  elims[0].row,
                  elims[0].col,
                  0,
                  'CAGE_BOUND',
                  elims,
                  `Cage #${cage.id} (${cage.target} ${cage.operation}) reduced ${elims.length} cell domain(s).`,
                  b,
                  d,
                  'DOMAIN_REDUCED',
                  'applyCageBounds',
                  371,
                  cursor.nodeId,
                  cursor.parentNodeId,
                  cursor.depth,
                  'VALID_CANDIDATE',
                  maskToValues(d[elims[0].row][elims[0].col], n),
                  maskToValues(beforeCage[elims[0].row][elims[0].col], n)
                );
              }
            }
          }
        }
      }

      if ((config.gameType === 'TOWERS' || config.gameType === 'COMBINED') && config.towerClues) {
        if (!checkTowerBounds(b, n, config.towerClues)) {
          if (cap > 0) {
            record(
              'PRUNE_BOUND',
              -1,
              -1,
              0,
              'TOWER_BOUND',
              [],
              'Pruned branch: skyline tower visibility clue bound violated.',
              b,
              d,
              'BRANCH_PRUNED',
              'checkDirectedPrefixBound',
              699,
              cursor.nodeId,
              cursor.parentNodeId,
              cursor.depth,
              'PRUNED'
            );
          }
          return false;
        }
      }
    }
    return true;
  };

  const search = (b: number[][], d: number[][], entryNodeId: number, entryParentId: number | null, entryDepth: number): boolean => {
    const cursor: NodeCursor = { nodeId: entryNodeId, parentNodeId: entryParentId, depth: entryDepth };
    if (!propagate(b, d, cursor)) {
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
            record(
              'PRUNE_BOUND',
              r,
              c,
              0,
              'MRV_BRANCH',
              [],
              `Pruned branch: [${r + 1}][${c + 1}] has 0 remaining candidates.`,
              b,
              d,
              'BRANCH_PRUNED',
              'propagateAndSearch',
              205,
              cursor.nodeId,
              cursor.parentNodeId,
              cursor.depth,
              'PRUNED'
            );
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

    if (bestR === -1) {
      lastSolvedNodeId = cursor.nodeId;
      lastSolvedDepth = cursor.depth;
      return true;
    }

    const mask = d[bestR][bestC];
    const cands = maskToValues(mask, n);
    record(
      'MRV_SELECT',
      bestR,
      bestC,
      0,
      'MRV_BRANCH',
      [],
      `MRV selected cell [${bestR + 1}][${bestC + 1}] with ${cands.length} candidate(s): {${cands.join(', ')}}.`,
      b,
      d,
      'MRV_SELECTED',
      'propagateAndSearch',
      205,
      cursor.nodeId,
      cursor.parentNodeId,
      cursor.depth,
      'EXPLORING',
      cands,
      cands
    );

    for (const v of cands) {
      const childNodeId = nextNodeId++;
      const childDepth = cursor.depth + 1;
      nodesExplored++;
      const nb = b.map((row) => [...row]);
      const nd = d.map((row) => [...row]);
      nb[bestR][bestC] = v;
      nd[bestR][bestC] = 1 << v;
      steps.push({ row: bestR, col: bestC, value: v });

      record(
        'BRANCH_ASSIGN',
        bestR,
        bestC,
        v,
        'MRV_BRANCH',
        [],
        `Created child branch #${childNodeId}: assigning ${v} to MRV cell [${bestR + 1}][${bestC + 1}].`,
        nb,
        nd,
        'BRANCH_CREATED',
        'propagateAndSearch',
        242,
        childNodeId,
        cursor.nodeId,
        childDepth,
        'EXPLORING',
        [v],
        cands
      );

      if (search(nb, nd, childNodeId, cursor.nodeId, childDepth)) {
        for (let r = 0; r < n; r++) b[r] = nb[r];
        return true;
      }
      steps.pop();
      record(
        'BACKTRACK',
        bestR,
        bestC,
        v,
        'MRV_BRANCH',
        [],
        `Branch #${childNodeId} ([${bestR + 1}][${bestC + 1}] = ${v}) failed. Returning to parent node to explore another candidate.`,
        b,
        d,
        'BACKTRACK',
        'propagateAndSearch',
        264,
        childNodeId,
        cursor.nodeId,
        childDepth,
        'BACKTRACKED',
        [],
        [v]
      );
    }
    return false;
  };

  record(
    'DOMAIN_REDUCTION',
    -1,
    -1,
    0,
    'MRV_BRANCH',
    [],
    `Initialized Root node with initial puzzle clues and candidate domains {1..${n}}.`,
    board,
    domains,
    'ROOT_CREATED',
    'propagateAndSearch',
    192,
    0,
    null,
    0,
    'EXPLORING'
  );
  const solved = search(board, domains, 0, null, 0);
  if (solved) {
    record(
      'SOLUTION_FOUND',
      -1,
      -1,
      0,
      'MRV_BRANCH',
      [],
      'Branch-and-Bound completed a valid solution!',
      board,
      domains,
      'SOLUTION_FOUND',
      'propagateAndSearch',
      162,
      lastSolvedNodeId,
      null,
      lastSolvedDepth,
      'SOLUTION_PATH'
    );
  }

  return {
    solved,
    board: solved ? board : null,
    solutionPath: solved ? steps : [],
    nodesExplored,
    prunedBranches,
    elapsedMs: Number((performance.now() - start).toFixed(2)),
    traceTruncated,
    traceSteps,
  };
}
