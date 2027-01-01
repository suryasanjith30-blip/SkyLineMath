import { SolverSourceResponse } from '../types/multiplayer';

function toSection(methodName: string, startLine: number, code: string) {
  const rawLines = code.split('\n');
  return {
    methodName,
    startLine,
    endLine: startLine + rawLines.length - 1,
    lines: rawLines.map((text, i) => ({
      lineNumber: startLine + i,
      text,
    })),
  };
}

export const FALLBACK_BACKTRACKING_SOURCE: SolverSourceResponse = {
  algorithm: 'BACKTRACKING',
  className: 'BacktrackingSolver.java',
  sections: [
    toSection(
      'backtrack',
      113,
      `    private boolean backtrack(State s, int idx, int parentNodeId, int depth) {
        if (idx == s.totalCells) {
            return true;
        }
        int r = idx / s.n;
        int c = idx % s.n;
        if (s.fixed[r][c]) {
            return backtrack(s, idx + 1, parentNodeId, depth);
        }

        s.record(TraceAction.TEST_CANDIDATE, r, c, 0, ...);

        int usedMask = s.rowUsed[r] | s.colUsed[c];
        for (int v = 1; v <= s.n; v++) {
            int bit = 1 << v;
            if ((usedMask & bit) != 0) {
                continue;
            }
            int childNodeId = s.allocateNodeId();
            int childDepth = depth + 1;
            s.nodesVisited++;
            s.place(r, c, v);
            ...
            ConsistencyViolation violation = checkLocalConsistencyReason(s, r, c);
            if (violation == null) {
                s.lastAcceptedNodeId = childNodeId;
                s.lastDepth = childDepth;
                ...
                if (backtrack(s, idx + 1, childNodeId, childDepth)) {
                    return true;
                }
                s.remove(r, c, v);
                ...
            } else {
                ...
                s.remove(r, c, v);
            }
        }
        return false;
    }`
    ),
    toSection(
      'checkLocalConsistencyReason',
      199,
      `    private ConsistencyViolation checkLocalConsistencyReason(State s, int r, int c) {
        if ((s.gameType == GameType.KEEN || s.gameType == GameType.COMBINED) && s.cageByCell[r][c] != null) {
            CageDto cage = s.cageByCell[r][c];
            if (!checkCagePartialOrFull(s.board, cage)) {
                return new ConsistencyViolation(...);
            }
        }
        if ((s.gameType == GameType.TOWERS || s.gameType == GameType.COMBINED) && s.clues != null) {
            if (s.rowFilled[r] == s.n) {
                int left = s.clues.left() != null ? s.clues.left()[r] : 0;
                int right = s.clues.right() != null ? s.clues.right()[r] : 0;
                if (left > 0 && PuzzleGeneratorService.countVisible(s.board[r]) != left) {
                    return new ConsistencyViolation(...);
                }
            }
        }
        return null;
    }`
    ),
    toSection(
      'checkCagePartialOrFull',
      253,
      `    static boolean checkCagePartialOrFull(int[][] board, CageDto cage) {
        List<CellCoord> cells = cage.cells();
        int filled = 0; int sum = 0; int prod = 1;
        for (CellCoord cell : cells) {
            int v = board[cell.row()][cell.col()];
            if (v > 0) { filled++; sum += v; prod *= v; }
        }
        boolean complete = (filled == cells.size());
        return switch (cage.operation()) {
            case NONE -> !complete || vals.get(0) == cage.target();
            case ADD -> complete ? (sum == cage.target()) : (sum < cage.target());
            case MUL -> complete ? (prod == cage.target()) : (cage.target() % prod == 0);
            case SUB -> !complete || Math.abs(vals.get(0) - vals.get(1)) == cage.target();
            case DIV -> !complete || (max / min) == cage.target();
        };
    }`
    ),
    toSection(
      'place / remove',
      380,
      `        void place(int r, int c, int v) {
            board[r][c] = v;
            int bit = 1 << v;
            rowUsed[r] |= bit;
            colUsed[c] |= bit;
            rowFilled[r]++;
            colFilled[c]++;
        }

        void remove(int r, int c, int v) {
            board[r][c] = 0;
            int bit = ~(1 << v);
            rowUsed[r] &= bit;
            colUsed[c] &= bit;
            rowFilled[r]--;
            colFilled[c]--;
        }`
    ),
  ],
};

export const FALLBACK_BRANCH_BOUND_SOURCE: SolverSourceResponse = {
  algorithm: 'BRANCH_BOUND',
  className: 'BranchBoundSolver.java',
  sections: [
    toSection(
      'propagateAndSearch',
      177,
      `    private boolean propagateAndSearch(...) {
        if (!propagateBounds(config, cageByCell, board, domains, metrics, ...)) {
            metrics.prunedBranches++;
            return false;
        }
        // MRV branching: choose unassigned cell with fewest valid candidates
        int bestR = -1, bestC = -1, bestCount = Integer.MAX_VALUE;
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                if (board[r][c] == 0) {
                    int count = Integer.bitCount(domains[r][c]);
                    if (count == 0) return false;
                    if (count < bestCount) { bestCount = count; bestR = r; bestC = c; }
                }
            }
        }
        if (bestR == -1) return true;
        int mask = domains[bestR][bestC];
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) == 0) continue;
            metrics.nodesExplored++;
            nextBoard[bestR][bestC] = v;
            nextDomains[bestR][bestC] = 1 << v;
            if (propagateAndSearch(..., childNodeId, currentNodeId, childDepth)) return true;
            steps.remove(steps.size() - 1);
        }
        return false;
    }`
    ),
    toSection(
      'propagateBounds',
      263,
      `    private boolean propagateBounds(...) {
        while (changed) {
            changed = false;
            // 1. Row & column uniqueness elimination + naked singles
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    if (board[r][c] > 0) { /* eliminate peers */ }
                    else if (Integer.bitCount(domains[r][c]) == 1) {
                        board[r][c] = Integer.numberOfTrailingZeros(domains[r][c]);
                    }
                }
            }
            // 2. Cage arithmetic bounds
            if (config.cages() != null) {
                for (CageDto cage : config.cages()) {
                    if (applyCageBounds(board, domains, cage, n, ...) < 0) return false;
                }
            }
            // 3. Tower visibility prefix bounds
            if (config.towerClues() != null && !checkTowerBounds(...)) return false;
        }
        return true;
    }`
    ),
    toSection(
      'applyCageBounds',
      366,
      `    private int applyCageBounds(int[][] board, int[][] domains, CageDto cage, int n, ...) {
        // Check assigned sums/products & narrow remaining empty cell bitmasks
        if (op == CageOperation.ADD) {
            if (target < assignedSum + remCount || target > assignedSum + remCount * n) return -1;
            // eliminate infeasible addends from domains
        } else if (op == CageOperation.MUL) {
            if (target % assignedProd != 0) return -1;
            // eliminate non-divisors from domains
        }
        return narrowed ? 1 : 0;
    }`
    ),
    toSection(
      'checkDirectedPrefixBound',
      635,
      `    private boolean checkDirectedPrefixBound(int[] line, int n, int clue, boolean forward, ...) {
        int prefixVisible = 0, maxPrefix = 0, remainingSlots = 0;
        // Count visible prefix & calculate minPossible / maxPossible bounds
        int minPossible = prefixVisible + (maxPrefix < n ? 1 : 0);
        int maxPossible = prefixVisible + Math.min(remainingSlots, n - maxPrefix);
        if (clue < minPossible || clue > maxPossible) {
            return false; // Pruned by visibility prefix bound
        }
        return true;
    }`
    ),
  ],
};
