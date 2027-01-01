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

    public static final int DEFAULT_MAX_TRACE_STEPS = 1500;

    public enum TraceAction {
        DOMAIN_REDUCTION,
        MRV_SELECT,
        BRANCH_ASSIGN,
        PRUNE_BOUND,
        SOLUTION_FOUND
    }

    public enum BoundSource {
        LATIN_ROW_COL,
        CAGE_BOUND,
        TOWER_BOUND,
        NAKED_SINGLE,
        MRV_BRANCH
    }

    public record EliminatedCandidate(
            int row,
            int col,
            List<Integer> values,
            BoundSource source
    ) {
    }

    public record PlacementStep(int row, int col, int value) {
    }

    public record BranchBoundTraceStep(
            int stepIndex,
            TraceAction action,
            int row,
            int col,
            int value,
            BoundSource source,
            List<EliminatedCandidate> eliminated,
            String reason,
            int[][] boardSnapshot,
            int[][] domainsSnapshot
    ) {
    }

    public record BranchBoundOutcome(
            boolean solved,
            int[][] board,
            List<PlacementStep> steps,
            long nodesExplored,
            long prunedBranches,
            long elapsedMs
    ) {
    }

    public record BranchBoundTraceOutcome(
            boolean solved,
            int[][] board,
            List<PlacementStep> solutionPath,
            long nodesExplored,
            long prunedBranches,
            long elapsedMs,
            boolean traceTruncated,
            List<BranchBoundTraceStep> traceSteps
    ) {
    }

    public BranchBoundOutcome solve(PuzzlePublicConfig config) {
        BranchBoundTraceOutcome outcome = solveInternal(config, 0);
        return new BranchBoundOutcome(
                outcome.solved(),
                outcome.board(),
                outcome.solutionPath(),
                outcome.nodesExplored(),
                outcome.prunedBranches(),
                outcome.elapsedMs()
        );
    }

    public BranchBoundTraceOutcome solveWithTrace(PuzzlePublicConfig config, int maxTraceSteps) {
        int cap = maxTraceSteps > 0 ? Math.min(maxTraceSteps, 5000) : DEFAULT_MAX_TRACE_STEPS;
        return solveInternal(config, cap);
    }

    private BranchBoundTraceOutcome solveInternal(PuzzlePublicConfig config, int maxTraceSteps) {
        long startNs = System.nanoTime();
        int n = config.gridSize();
        int fullMask = ((1 << n) - 1) << 1; // bits 1..n

        int[][] board = new int[n][n];
        int[][] domains = new int[n][n];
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

        Metrics metrics = new Metrics(maxTraceSteps);
        List<PlacementStep> steps = new ArrayList<>();
        boolean ok = propagateAndSearch(config, cageByCell, board, domains, steps, metrics);
        if (ok) {
            metrics.record(TraceAction.SOLUTION_FOUND, -1, -1, 0, BoundSource.MRV_BRANCH, List.of(),
                    "Branch-and-Bound completed a valid solution.", board, domains);
        }
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        return new BranchBoundTraceOutcome(
                ok,
                ok ? board : null,
                ok ? steps : List.of(),
                metrics.nodesExplored,
                metrics.prunedBranches,
                elapsedMs,
                metrics.traceTruncated,
                metrics.trace != null ? metrics.trace : List.of()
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
        if (!propagateBounds(config, cageByCell, board, domains, metrics)) {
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
                        metrics.record(TraceAction.PRUNE_BOUND, r, c, 0, BoundSource.MRV_BRANCH, List.of(),
                                "Pruned branch: cell (" + (r + 1) + "," + (c + 1) + ") has 0 remaining candidates.",
                                board, domains);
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

        metrics.record(TraceAction.MRV_SELECT, bestR, bestC, 0, BoundSource.MRV_BRANCH, List.of(),
                "MRV selected (" + (bestR + 1) + "," + (bestC + 1) + ") with " + bestCount
                        + " candidate(s): " + formatMask(domains[bestR][bestC], n) + ".",
                board, domains);

        int mask = domains[bestR][bestC];
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) == 0) continue;

            metrics.nodesExplored++;
            int[][] nextBoard = copyGrid(board);
            int[][] nextDomains = copyGrid(domains);
            nextBoard[bestR][bestC] = v;
            nextDomains[bestR][bestC] = 1 << v;
            steps.add(new PlacementStep(bestR, bestC, v));

            metrics.record(TraceAction.BRANCH_ASSIGN, bestR, bestC, v, BoundSource.MRV_BRANCH, List.of(),
                    "Branching: assigning " + v + " to MRV cell (" + (bestR + 1) + "," + (bestC + 1) + ").",
                    nextBoard, nextDomains);

            if (propagateAndSearch(config, cageByCell, nextBoard, nextDomains, steps, metrics)) {
                for (int r = 0; r < n; r++) {
                    System.arraycopy(nextBoard[r], 0, board[r], 0, n);
                }
                for (int r = 0; r < n; r++) {
                    System.arraycopy(nextDomains[r], 0, domains[r], 0, n);
                }
                return true;
            }
            steps.remove(steps.size() - 1);
        }
        return false;
    }

    private boolean propagateBounds(
            PuzzlePublicConfig config,
            CageDto[][] cageByCell,
            int[][] board,
            int[][] domains,
            Metrics metrics
    ) {
        int n = config.gridSize();
        boolean changed = true;

        while (changed) {
            changed = false;

            // 1. Row & column uniqueness elimination + naked singles
            List<EliminatedCandidate> latinElims = new ArrayList<>();
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    if (board[r][c] > 0) {
                        int val = board[r][c];
                        int bit = 1 << val;
                        for (int k = 0; k < n; k++) {
                            if (k != c) {
                                if (board[r][k] == val) {
                                    metrics.record(TraceAction.PRUNE_BOUND, r, k, val, BoundSource.LATIN_ROW_COL, List.of(),
                                            "Pruned: duplicate " + val + " in row " + (r + 1) + ".", board, domains);
                                    return false;
                                }
                                if ((domains[r][k] & bit) != 0) {
                                    domains[r][k] &= ~bit;
                                    latinElims.add(new EliminatedCandidate(r, k, List.of(val), BoundSource.LATIN_ROW_COL));
                                    if (domains[r][k] == 0) {
                                        metrics.record(TraceAction.PRUNE_BOUND, r, k, 0, BoundSource.LATIN_ROW_COL, latinElims,
                                                "Pruned: row uniqueness emptied domain at (" + (r + 1) + "," + (k + 1) + ").",
                                                board, domains);
                                        return false;
                                    }
                                    changed = true;
                                }
                            }
                            if (k != r) {
                                if (board[k][c] == val) {
                                    metrics.record(TraceAction.PRUNE_BOUND, k, c, val, BoundSource.LATIN_ROW_COL, List.of(),
                                            "Pruned: duplicate " + val + " in column " + (c + 1) + ".", board, domains);
                                    return false;
                                }
                                if ((domains[k][c] & bit) != 0) {
                                    domains[k][c] &= ~bit;
                                    latinElims.add(new EliminatedCandidate(k, c, List.of(val), BoundSource.LATIN_ROW_COL));
                                    if (domains[k][c] == 0) {
                                        metrics.record(TraceAction.PRUNE_BOUND, k, c, 0, BoundSource.LATIN_ROW_COL, latinElims,
                                                "Pruned: column uniqueness emptied domain at (" + (k + 1) + "," + (c + 1) + ").",
                                                board, domains);
                                        return false;
                                    }
                                    changed = true;
                                }
                            }
                        }
                    } else if (Integer.bitCount(domains[r][c]) == 1) {
                        int val = Integer.numberOfTrailingZeros(domains[r][c]);
                        board[r][c] = val;
                        changed = true;
                        metrics.record(TraceAction.DOMAIN_REDUCTION, r, c, val, BoundSource.NAKED_SINGLE, List.of(),
                                "Forced naked single " + val + " at (" + (r + 1) + "," + (c + 1) + ").", board, domains);
                    }
                }
            }
            if (!latinElims.isEmpty()) {
                metrics.record(TraceAction.DOMAIN_REDUCTION, -1, -1, 0, BoundSource.LATIN_ROW_COL, latinElims,
                        "Latin row/column uniqueness eliminated " + latinElims.size() + " candidate(s).",
                        board, domains);
            }

            // 2. Cage arithmetic bounds (Branch-and-Bound feasibility & domain narrowing)
            if ((config.gameType() == GameType.KEEN || config.gameType() == GameType.COMBINED)
                    && config.cages() != null) {
                for (CageDto cage : config.cages()) {
                    int res = applyCageBounds(board, domains, cage, n, metrics);
                    if (res < 0) return false;
                    if (res > 0) changed = true;
                }
            }

            // 3. Tower visibility prefix & completion bounds
            if ((config.gameType() == GameType.TOWERS || config.gameType() == GameType.COMBINED)
                    && config.towerClues() != null) {
                if (!checkTowerBounds(board, domains, n, config.towerClues(), metrics)) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Returns -1 if infeasible (prune), 0 if unchanged, 1 if domains narrowed.
     */
    private int applyCageBounds(int[][] board, int[][] domains, CageDto cage, int n, Metrics metrics) {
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

        if (empty.isEmpty()) {
            boolean ok = switch (op) {
                case NONE -> assignedVals.get(0) == target;
                case ADD -> assignedSum == target;
                case MUL -> assignedProd == target;
                case SUB -> Math.abs(assignedVals.get(0) - assignedVals.get(1)) == target;
                case DIV -> {
                    int max = Math.max(assignedVals.get(0), assignedVals.get(1));
                    int min = Math.min(assignedVals.get(0), assignedVals.get(1));
                    yield min != 0 && max % min == 0 && (max / min) == target;
                }
            };
            if (!ok) {
                CellCoord first = cells.get(0);
                metrics.record(TraceAction.PRUNE_BOUND, first.row(), first.col(), 0, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + " (" + target + " " + op + "): exact target unsatisfied.",
                        board, domains);
                return -1;
            }
            return 0;
        }

        int remCount = empty.size();
        List<EliminatedCandidate> cageElims = new ArrayList<>();

        if (op == CageOperation.NONE && remCount == 1) {
            CellCoord c = empty.get(0);
            int oldMask = domains[c.row()][c.col()];
            int needBit = 1 << target;
            if ((oldMask & needBit) == 0) {
                metrics.record(TraceAction.PRUNE_BOUND, c.row(), c.col(), target, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + ": target " + target + " unavailable at ("
                                + (c.row() + 1) + "," + (c.col() + 1) + ").", board, domains);
                return -1;
            }
            if (oldMask != needBit) {
                domains[c.row()][c.col()] = needBit;
                cageElims.add(new EliminatedCandidate(c.row(), c.col(), removedValues(oldMask, needBit, n), BoundSource.CAGE_BOUND));
                metrics.record(TraceAction.DOMAIN_REDUCTION, c.row(), c.col(), 0, BoundSource.CAGE_BOUND, cageElims,
                        "Cage #" + cage.id() + " fixed cell (" + (c.row() + 1) + "," + (c.col() + 1) + ") to " + target + ".",
                        board, domains);
                return 1;
            }
            return 0;
        }

        if (op == CageOperation.ADD) {
            int minBound = assignedSum + remCount;
            int maxBound = assignedSum + remCount * n;
            if (target < minBound || target > maxBound) {
                CellCoord first = empty.get(0);
                metrics.record(TraceAction.PRUNE_BOUND, first.row(), first.col(), 0, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + " ADD bound: target " + target
                                + " outside achievable [" + minBound + ", " + maxBound + "].",
                        board, domains);
                return -1;
            }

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
                if (newMask == 0) {
                    metrics.record(TraceAction.PRUNE_BOUND, c.row(), c.col(), 0, BoundSource.CAGE_BOUND, cageElims,
                            "Pruned by cage #" + cage.id() + " ADD bound at (" + (c.row() + 1) + "," + (c.col() + 1) + ").",
                            board, domains);
                    return -1;
                }
                if (newMask != mask) {
                    domains[c.row()][c.col()] = newMask;
                    cageElims.add(new EliminatedCandidate(c.row(), c.col(), removedValues(mask, newMask, n), BoundSource.CAGE_BOUND));
                }
            }
        } else if (op == CageOperation.MUL) {
            if (target % assignedProd != 0) {
                CellCoord first = empty.get(0);
                metrics.record(TraceAction.PRUNE_BOUND, first.row(), first.col(), 0, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + " MUL bound: partial product " + assignedProd
                                + " does not divide target " + target + ".",
                        board, domains);
                return -1;
            }
            int remTarget = target / assignedProd;
            long maxRemProd = 1;
            for (int i = 0; i < remCount; i++) maxRemProd *= n;
            if (remTarget > maxRemProd) {
                CellCoord first = empty.get(0);
                metrics.record(TraceAction.PRUNE_BOUND, first.row(), first.col(), 0, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + " MUL bound: remaining product " + remTarget
                                + " exceeds max " + maxRemProd + ".",
                        board, domains);
                return -1;
            }

            for (CellCoord c : empty) {
                int mask = domains[c.row()][c.col()];
                int newMask = 0;
                for (int v = 1; v <= n; v++) {
                    if ((mask & (1 << v)) != 0 && remTarget % v == 0) {
                        newMask |= (1 << v);
                    }
                }
                if (newMask == 0) {
                    metrics.record(TraceAction.PRUNE_BOUND, c.row(), c.col(), 0, BoundSource.CAGE_BOUND, cageElims,
                            "Pruned by cage #" + cage.id() + " MUL divisor bound at (" + (c.row() + 1) + "," + (c.col() + 1) + ").",
                            board, domains);
                    return -1;
                }
                if (newMask != mask) {
                    domains[c.row()][c.col()] = newMask;
                    cageElims.add(new EliminatedCandidate(c.row(), c.col(), removedValues(mask, newMask, n), BoundSource.CAGE_BOUND));
                }
            }
        } else if ((op == CageOperation.SUB || op == CageOperation.DIV) && cells.size() == 2 && remCount == 1) {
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
            if (newMask == 0) {
                metrics.record(TraceAction.PRUNE_BOUND, c.row(), c.col(), 0, BoundSource.CAGE_BOUND, List.of(),
                        "Pruned by cage #" + cage.id() + " " + op + " bound at (" + (c.row() + 1) + "," + (c.col() + 1) + ").",
                        board, domains);
                return -1;
            }
            if (newMask != mask) {
                domains[c.row()][c.col()] = newMask;
                cageElims.add(new EliminatedCandidate(c.row(), c.col(), removedValues(mask, newMask, n), BoundSource.CAGE_BOUND));
            }
        }

        if (!cageElims.isEmpty()) {
            EliminatedCandidate first = cageElims.get(0);
            metrics.record(TraceAction.DOMAIN_REDUCTION, first.row(), first.col(), 0, BoundSource.CAGE_BOUND, cageElims,
                    "Cage #" + cage.id() + " (" + target + " " + op + ") reduced domains in " + cageElims.size() + " cell(s).",
                    board, domains);
            return 1;
        }
        return 0;
    }

    private boolean checkTowerBounds(int[][] board, int[][] domains, int n, TowerCluesDto clues, Metrics metrics) {
        for (int r = 0; r < n; r++) {
            int[] row = board[r];
            int[] rowDom = domains[r];
            if (!checkLineTowerBounds(row, rowDom, n, clues.left()[r], clues.right()[r], true, r, board, domains, metrics)) {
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
            if (!checkLineTowerBounds(col, colDom, n, clues.top()[c], clues.bottom()[c], false, c, board, domains, metrics)) {
                return false;
            }
        }
        return true;
    }

    private boolean checkLineTowerBounds(
            int[] line,
            int[] lineDom,
            int n,
            int forwardClue,
            int backwardClue,
            boolean isRow,
            int lineIndex,
            int[][] board,
            int[][] domains,
            Metrics metrics
    ) {
        boolean full = true;
        for (int v : line) {
            if (v == 0) {
                full = false;
                break;
            }
        }
        if (full) {
            if (forwardClue > 0 && PuzzleGeneratorService.countVisible(line) != forwardClue) {
                metrics.record(TraceAction.PRUNE_BOUND, isRow ? lineIndex : 0, isRow ? 0 : lineIndex, 0,
                        BoundSource.TOWER_BOUND, List.of(),
                        "Pruned by tower " + (isRow ? "left" : "top") + " clue " + forwardClue
                                + " on " + (isRow ? "row " : "column ") + (lineIndex + 1) + ".",
                        board, domains);
                return false;
            }
            if (backwardClue > 0 && PuzzleGeneratorService.countVisibleReversed(line) != backwardClue) {
                metrics.record(TraceAction.PRUNE_BOUND, isRow ? lineIndex : n - 1, isRow ? n - 1 : lineIndex, 0,
                        BoundSource.TOWER_BOUND, List.of(),
                        "Pruned by tower " + (isRow ? "right" : "bottom") + " clue " + backwardClue
                                + " on " + (isRow ? "row " : "column ") + (lineIndex + 1) + ".",
                        board, domains);
                return false;
            }
            return true;
        }
        if (forwardClue > 0 && !checkDirectedPrefixBound(line, n, forwardClue, true, isRow, lineIndex, board, domains, metrics)) {
            return false;
        }
        if (backwardClue > 0 && !checkDirectedPrefixBound(line, n, backwardClue, false, isRow, lineIndex, board, domains, metrics)) {
            return false;
        }
        return true;
    }

    private boolean checkDirectedPrefixBound(
            int[] line,
            int n,
            int clue,
            boolean forward,
            boolean isRow,
            int lineIndex,
            int[][] board,
            int[][] domains,
            Metrics metrics
    ) {
        int prefixVisible = 0;
        int maxPrefix = 0;
        int remainingSlots = 0;
        boolean hitEmpty = false;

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

        int minPossible = prefixVisible + (maxPrefix < n ? 1 : 0);
        int maxPossible = prefixVisible + Math.min(remainingSlots, n - maxPrefix);
        if (clue < minPossible || clue > maxPossible) {
            String dir = isRow ? (forward ? "left" : "right") : (forward ? "top" : "bottom");
            int focusR = isRow ? lineIndex : (forward ? 0 : n - 1);
            int focusC = isRow ? (forward ? 0 : n - 1) : lineIndex;
            metrics.record(TraceAction.PRUNE_BOUND, focusR, focusC, 0, BoundSource.TOWER_BOUND, List.of(),
                    "Pruned by tower " + dir + " visibility bound (" + (isRow ? "row " : "col ") + (lineIndex + 1)
                            + "): clue " + clue + " outside achievable [" + minPossible + ", " + maxPossible + "].",
                    board, domains);
            return false;
        }
        return true;
    }

    private static List<Integer> removedValues(int oldMask, int newMask, int n) {
        int diff = oldMask & ~newMask;
        List<Integer> list = new ArrayList<>();
        for (int v = 1; v <= n; v++) {
            if ((diff & (1 << v)) != 0) list.add(v);
        }
        return list;
    }

    private static String formatMask(int mask, int n) {
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) != 0) {
                if (!first) sb.append(',');
                sb.append(v);
                first = false;
            }
        }
        return sb.append('}').toString();
    }

    private static int[][] copyGrid(int[][] src) {
        int[][] copy = new int[src.length][];
        for (int i = 0; i < src.length; i++) copy[i] = src[i].clone();
        return copy;
    }

    private static final class Metrics {
        final int maxTraceSteps;
        final List<BranchBoundTraceStep> trace;
        long nodesExplored = 0;
        long prunedBranches = 0;
        boolean traceTruncated = false;

        Metrics(int maxTraceSteps) {
            this.maxTraceSteps = maxTraceSteps;
            this.trace = maxTraceSteps > 0 ? new ArrayList<>() : null;
        }

        void record(
                TraceAction action,
                int row,
                int col,
                int value,
                BoundSource source,
                List<EliminatedCandidate> eliminated,
                String reason,
                int[][] board,
                int[][] domains
        ) {
            if (trace == null || maxTraceSteps <= 0) return;
            if (trace.size() >= maxTraceSteps) {
                traceTruncated = true;
                return;
            }
            trace.add(new BranchBoundTraceStep(
                    trace.size(),
                    action,
                    row,
                    col,
                    value,
                    source,
                    eliminated,
                    reason,
                    copyGrid(board),
                    copyGrid(domains)
            ));
        }
    }
}
