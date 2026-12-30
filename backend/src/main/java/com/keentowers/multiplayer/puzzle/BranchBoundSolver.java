package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.CageOperation;
import com.keentowers.multiplayer.domain.enums.GameType;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Branch-and-Bound solver for KEEN, TOWERS, and COMBINED puzzles.
 * Uses Minimum Remaining Values (MRV) branching, domain propagation,
 * arithmetic lower/upper bounds on cages, and tower visibility prefix bounds.
 */
@Service
public class BranchBoundSolver {

    // Records a candidate placement made during recursive branching.
    public record PlacementStep(int row, int col, int value) {
    }

    // Exposes the solution, successful branch placements, and search statistics.
    public record BranchBoundOutcome(
            boolean solved,
            int[][] board,
            List<PlacementStep> steps,
            long nodesExplored,
            long prunedBranches,
            long elapsedMs
    ) {
    }

    // Initializes the puzzle state and starts the recursive search.
    public BranchBoundOutcome solve(PuzzlePublicConfig config) {
        long startNs = System.nanoTime();
        int n = config.gridSize();
        int fullMask = ((1 << n) - 1) << 1; // bits 1..n

        // Zero represents an empty cell; each domain is a bitmask of allowed values.
        int[][] board = new int[n][n];
        int[][] domains = new int[n][n];
        // Build a cell-to-cage lookup from the supplied configuration.
        CageDto[][] cageByCell = new CageDto[n][n];
        if (config.cages() != null) {
            for (CageDto cage : config.cages()) {
                for (CellCoord cell : cage.cells()) {
                    cageByCell[cell.row()][cell.col()] = cage;
                }
            }
        }

        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                int given = config.initialGrid()[r][c];
                if (given > 0) {
                    board[r][c] = given;
                    domains[r][c] = 1 << given;
                } else {
                    domains[r][c] = fullMask;
                }
            }
        }

        // Keep statistics and branch history local to this solve call.
        Metrics metrics = new Metrics();
        List<PlacementStep> steps = new ArrayList<>();
        boolean ok = propagateAndSearch(config, cageByCell, board, domains, steps, metrics);
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        return new BranchBoundOutcome(
                ok,
                ok ? board : null,
                ok ? steps : List.of(),
                metrics.nodesExplored,
                metrics.prunedBranches,
                elapsedMs
        );
    }

    private boolean propagateAndSearch(
            PuzzlePublicConfig config,
            CageDto[][] cageByCell,
            int[][] board,
            int[][] domains,
            List<PlacementStep> steps,
            Metrics metrics
    ) {
        int n = config.gridSize();
        // Prune the current branch when its constraints cannot be satisfied.
        if (!propagateBounds(config, cageByCell, board, domains)) {
            metrics.prunedBranches++;
            return false;
        }

        // MRV branching: choose unassigned cell with fewest valid candidates
        int bestR = -1;
        int bestC = -1;
        int bestCount = Integer.MAX_VALUE;
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                if (board[r][c] == 0) {
                    int count = Integer.bitCount(domains[r][c]);
                    if (count == 0) {
                        metrics.prunedBranches++;
                        return false;
                    }
                    if (count < bestCount) {
                        bestCount = count;
                        bestR = r;
                        bestC = c;
                    }
                }
            }
        }

        if (bestR == -1) {
            return true; // All cells assigned and bounded constraints satisfied
        }

        // Try allowed candidates in ascending order, preserving the search order.
        int mask = domains[bestR][bestC];
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) == 0) continue;

            metrics.nodesExplored++;
            // Isolate each branch so failed attempts cannot modify its parent state.
            int[][] nextBoard = copyGrid(board);
            int[][] nextDomains = copyGrid(domains);
            nextBoard[bestR][bestC] = v;
            nextDomains[bestR][bestC] = 1 << v;
            steps.add(new PlacementStep(bestR, bestC, v));

            // On success, copy the solved board back to the caller.
            if (propagateAndSearch(config, cageByCell, nextBoard, nextDomains, steps, metrics)) {
                for (int r = 0; r < n; r++) {
                    System.arraycopy(nextBoard[r], 0, board[r], 0, n);
                }
                return true;
            }
            // Backtrack by removing the unsuccessful placement from the history.
            steps.remove(steps.size() - 1);
        }
        return false;
    }

    private boolean propagateBounds(
            PuzzlePublicConfig config,
            CageDto[][] cageByCell,
            int[][] board,
            int[][] domains
    ) {
        int n = config.gridSize();
        boolean changed = true;

        // Repeat propagation until no more domains or assignments change.
        while (changed) {
            changed = false;

            // 1. Row & column uniqueness elimination + naked singles
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    if (board[r][c] > 0) {
                        int bit = 1 << board[r][c];
                        for (int k = 0; k < n; k++) {
                            if (k != c) {
                                if (board[r][k] == board[r][c]) return false;
                                if ((domains[r][k] & bit) != 0) {
                                    domains[r][k] &= ~bit;
                                    if (domains[r][k] == 0) return false;
                                    changed = true;
                                }
                            }
                            if (k != r) {
                                if (board[k][c] == board[r][c]) return false;
                                if ((domains[k][c] & bit) != 0) {
                                    domains[k][c] &= ~bit;
                                    if (domains[k][c] == 0) return false;
                                    changed = true;
                                }
                            }
                        }
                    } else if (Integer.bitCount(domains[r][c]) == 1) {
                        int val = Integer.numberOfTrailingZeros(domains[r][c]);
                        board[r][c] = val;
                        changed = true;
                    }
                }
            }

            // 2. Cage arithmetic bounds (Branch-and-Bound feasibility & domain narrowing)
            if ((config.gameType() == GameType.KEEN || config.gameType() == GameType.COMBINED)
                    && config.cages() != null) {
                for (CageDto cage : config.cages()) {
                    int res = applyCageBounds(board, domains, cage, n);
                    if (res < 0) return false;
                    if (res > 0) changed = true;
                }
            }

            // 3. Tower visibility prefix & completion bounds
            if ((config.gameType() == GameType.TOWERS || config.gameType() == GameType.COMBINED)
                    && config.towerClues() != null) {
                if (!checkTowerBounds(board, domains, n, config.towerClues())) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Returns -1 if infeasible (prune), 0 if unchanged, 1 if domains narrowed.
     */
    private int applyCageBounds(int[][] board, int[][] domains, CageDto cage, int n) {
        List<CellCoord> cells = cage.cells();
        List<CellCoord> empty = new ArrayList<>();
        int assignedSum = 0;
        int assignedProd = 1;
        List<Integer> assignedVals = new ArrayList<>();

        for (CellCoord cell : cells) {
            int val = board[cell.row()][cell.col()];
            if (val > 0) {
                assignedSum += val;
                assignedProd *= val;
                assignedVals.add(val);
            } else {
                empty.add(cell);
            }
        }

        int target = cage.target();
        CageOperation op = cage.operation();

        // A fully assigned cage must satisfy its arithmetic target exactly.
        if (empty.isEmpty()) {
            return switch (op) {
                case NONE -> assignedVals.get(0) == target ? 0 : -1;
                case ADD -> assignedSum == target ? 0 : -1;
                case MUL -> assignedProd == target ? 0 : -1;
                case SUB -> Math.abs(assignedVals.get(0) - assignedVals.get(1)) == target ? 0 : -1;
                case DIV -> {
                    int max = Math.max(assignedVals.get(0), assignedVals.get(1));
                    int min = Math.min(assignedVals.get(0), assignedVals.get(1));
                    yield (min != 0 && max % min == 0 && (max / min) == target) ? 0 : -1;
                }
            };
        }

        int remCount = empty.size();
        boolean narrowed = false;

        // A single-cell cage permits only its target value.
        if (op == CageOperation.NONE && remCount == 1) {
            CellCoord c = empty.get(0);
            int needBit = 1 << target;
            if ((domains[c.row()][c.col()] & needBit) == 0) return -1;
            if (domains[c.row()][c.col()] != needBit) {
                domains[c.row()][c.col()] = needBit;
                narrowed = true;
            }
            return narrowed ? 1 : 0;
        }

        // Use the range 1..n to bound the possible sum of unassigned cells.
        if (op == CageOperation.ADD) {
            int minBound = assignedSum + remCount;
            int maxBound = assignedSum + remCount * n;
            if (target < minBound || target > maxBound) return -1;

            // Keep candidates only if the remaining cells could reach the target.
            int minOther = (remCount - 1);
            int maxOther = (remCount - 1) * n;
            for (CellCoord c : empty) {
                int mask = domains[c.row()][c.col()];
                int newMask = 0;
                for (int v = 1; v <= n; v++) {
                    if ((mask & (1 << v)) == 0) continue;
                    int lo = assignedSum + v + minOther;
                    int hi = assignedSum + v + maxOther;
                    if (target >= lo && target <= hi) {
                        newMask |= (1 << v);
                    }
                }
                if (newMask == 0) return -1;
                if (newMask != mask) {
                    domains[c.row()][c.col()] = newMask;
                    narrowed = true;
                }
            }
        } else if (op == CageOperation.MUL) {
            // The assigned product must divide the target for a completion to exist.
            if (target % assignedProd != 0) return -1;
            int remTarget = target / assignedProd;
            long maxRemProd = 1;
            for (int i = 0; i < remCount; i++) maxRemProd *= n;
            if (remTarget > maxRemProd) return -1;

            for (CellCoord c : empty) {
                int mask = domains[c.row()][c.col()];
                int newMask = 0;
                for (int v = 1; v <= n; v++) {
                    if ((mask & (1 << v)) != 0 && remTarget % v == 0) {
                        newMask |= (1 << v);
                    }
                }
                if (newMask == 0) return -1;
                if (newMask != mask) {
                    domains[c.row()][c.col()] = newMask;
                    narrowed = true;
                }
            }
        } else if ((op == CageOperation.SUB || op == CageOperation.DIV) && cells.size() == 2 && remCount == 1) {
            // With one fixed operand, test each remaining candidate directly.
            int fixedVal = assignedVals.get(0);
            CellCoord c = empty.get(0);
            int mask = domains[c.row()][c.col()];
            int newMask = 0;
            for (int v = 1; v <= n; v++) {
                if ((mask & (1 << v)) == 0) continue;
                boolean ok = (op == CageOperation.SUB)
                        ? Math.abs(fixedVal - v) == target
                        : (Math.max(fixedVal, v) % Math.min(fixedVal, v) == 0
                        && Math.max(fixedVal, v) / Math.min(fixedVal, v) == target);
                if (ok) newMask |= (1 << v);
            }
            if (newMask == 0) return -1;
            if (newMask != mask) {
                domains[c.row()][c.col()] = newMask;
                narrowed = true;
            }
        }
        return narrowed ? 1 : 0;
    }

    // Check horizontal and vertical visibility clues from both directions.
    private boolean checkTowerBounds(int[][] board, int[][] domains, int n, TowerCluesDto clues) {
        for (int r = 0; r < n; r++) {
            int[] row = board[r];
            int[] rowDom = domains[r];
            if (!checkLineTowerBounds(row, rowDom, n, clues.left()[r], clues.right()[r])) {
                return false;
            }
        }
        for (int c = 0; c < n; c++) {
            int[] col = new int[n];
            int[] colDom = new int[n];
            for (int r = 0; r < n; r++) {
                col[r] = board[r][c];
                colDom[r] = domains[r][c];
            }
            if (!checkLineTowerBounds(col, colDom, n, clues.top()[c], clues.bottom()[c])) {
                return false;
            }
        }
        return true;
    }

    private boolean checkLineTowerBounds(int[] line, int[] lineDom, int n, int forwardClue, int backwardClue) {
        boolean full = true;
        for (int v : line) {
            if (v == 0) {
                full = false;
                break;
            }
        }
        // Completed lines require exact visibility counts.
        if (full) {
            if (forwardClue > 0 && PuzzleGeneratorService.countVisible(line) != forwardClue) return false;
            if (backwardClue > 0 && PuzzleGeneratorService.countVisibleReversed(line) != backwardClue) return false;
            return true;
        }
        // Prefix bound from forward side
        if (forwardClue > 0 && !checkDirectedPrefixBound(line, lineDom, n, forwardClue, true)) {
            return false;
        }
        if (backwardClue > 0 && !checkDirectedPrefixBound(line, lineDom, n, backwardClue, false)) {
            return false;
        }
        return true;
    }

    // Bound visibility using the fixed prefix before the first empty cell.
    private boolean checkDirectedPrefixBound(int[] line, int[] lineDom, int n, int clue, boolean forward) {
        int prefixVisible = 0;
        int maxPrefix = 0;
        int remainingSlots = 0;
        boolean hitEmpty = false;

        // Traverse from the clue side; a taller value increases the visible count.
        for (int step = 0; step < n; step++) {
            int idx = forward ? step : (n - 1 - step);
            int v = line[idx];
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

        // Lower bound on visible towers from this direction: at least prefixVisible (plus 1 if maxPrefix < n)
        int minPossible = prefixVisible + (maxPrefix < n ? 1 : 0);
        if (clue < minPossible) return false;

        // Upper bound on visible towers: at most prefixVisible + min(remainingSlots, n - maxPrefix)
        int maxPossible = prefixVisible + Math.min(remainingSlots, n - maxPrefix);
        return clue <= maxPossible;
    }

    // Clone every row to avoid sharing mutable arrays between branches.
    private int[][] copyGrid(int[][] src) {
        int[][] copy = new int[src.length][];
        for (int row = 0; row < src.length; row++) {
            copy[row] = src[row].clone();
        }
        return copy;
    }

    // Mutable counters shared by recursive calls within one search.
    private static final class Metrics {
        long nodesExplored = 0;
        long prunedBranches = 0;
    }
}
