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

    // Exact 1-based line numbers in this source file for synchronized code highlighting
    private static final int LINE_BB_SOLVED = 162;
    private static final int LINE_BB_PROPAGATE_CALL = 192;
    private static final int LINE_BB_MRV_SELECT = 205;
    private static final int LINE_BB_BRANCH_ASSIGN = 242;
    private static final int LINE_BB_BACKTRACK = 264;
    private static final int LINE_PROP_LATIN = 297;
    private static final int LINE_PROP_NAKED_SINGLE = 340;
    private static final int LINE_PROP_CAGE_LOOP = 371;
    private static final int LINE_CAGE_BOUNDS = 390;
    private static final int LINE_CAGE_ADD_PRUNE = 471;
    private static final int LINE_CAGE_MUL_PRUNE = 507;
    private static final int LINE_TOWER_BOUNDS = 587;
    private static final int LINE_PREFIX_BOUND = 699;

    public enum TraceAction {
        DOMAIN_REDUCTION,
        MRV_SELECT,
        BRANCH_ASSIGN,
        PRUNE_BOUND,
        BACKTRACK,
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
            int[][] domainsSnapshot,
            String eventType,
            String methodName,
            int lineNumber,
            Integer nodeId,
            Integer parentNodeId,
            int depth,
            String branchStatus,
            List<Integer> currentDomain,
            List<Integer> previousDomain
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
        metrics.record(TraceAction.DOMAIN_REDUCTION, -1, -1, 0, BoundSource.MRV_BRANCH, List.of(),
                "Initialized Root node with initial puzzle clues and candidate domains {1.." + n + "}.",
                board, domains, "ROOT_CREATED", "propagateAndSearch", LINE_BB_PROPAGATE_CALL,
                0, null, 0, "EXPLORING", List.of(), List.of());

        List<PlacementStep> steps = new ArrayList<>();
        boolean ok = propagateAndSearch(config, cageByCell, board, domains, steps, metrics, 0, null, 0);
        if (ok) {
            metrics.record(TraceAction.SOLUTION_FOUND, -1, -1, 0, BoundSource.MRV_BRANCH, List.of(),
                    "Branch-and-Bound completed a valid solution!",
                    board, domains, "SOLUTION_FOUND", "propagateAndSearch", LINE_BB_SOLVED,
                    metrics.lastSolvedNodeId, null, metrics.lastSolvedDepth, "SOLUTION_PATH", List.of(), List.of());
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
            Metrics metrics,
            int entryNodeId,
            Integer entryParentId,
            int entryDepth
    ) {
        int n = config.gridSize();
        NodeCursor cursor = new NodeCursor(entryNodeId, entryParentId, entryDepth);
        if (!propagateBounds(config, cageByCell, board, domains, metrics, cursor)) {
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
                                "Pruned branch: cell [" + (r + 1) + "][" + (c + 1) + "] has 0 remaining candidates.",
                                board, domains, "BRANCH_PRUNED", "propagateAndSearch", LINE_BB_MRV_SELECT,
                                cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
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
            metrics.lastSolvedNodeId = cursor.nodeId;
            metrics.lastSolvedDepth = cursor.depth;
            return true; // All cells assigned and bounded constraints satisfied
        }

        List<Integer> mrvCands = maskValues(domains[bestR][bestC], n);
        metrics.record(TraceAction.MRV_SELECT, bestR, bestC, 0, BoundSource.MRV_BRANCH, List.of(),
                "MRV selected cell [" + (bestR + 1) + "][" + (bestC + 1) + "] with " + bestCount
                        + " remaining candidate(s): " + formatMask(domains[bestR][bestC], n) + ".",
                board, domains, "MRV_SELECTED", "propagateAndSearch", LINE_BB_MRV_SELECT,
                cursor.nodeId, cursor.parentNodeId, cursor.depth, "EXPLORING", mrvCands, mrvCands);

        int mask = domains[bestR][bestC];
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) == 0) continue;

            int childNodeId = metrics.allocateNodeId();
            int childDepth = cursor.depth + 1;
            metrics.nodesExplored++;
            int[][] nextBoard = copyGrid(board);
            int[][] nextDomains = copyGrid(domains);
            nextBoard[bestR][bestC] = v;
            nextDomains[bestR][bestC] = 1 << v;
            steps.add(new PlacementStep(bestR, bestC, v));

            metrics.record(TraceAction.BRANCH_ASSIGN, bestR, bestC, v, BoundSource.MRV_BRANCH, List.of(),
                    "Created child branch #" + childNodeId + ": assigning " + v + " to MRV cell ["
                            + (bestR + 1) + "][" + (bestC + 1) + "].",
                    nextBoard, nextDomains, "BRANCH_CREATED", "propagateAndSearch", LINE_BB_BRANCH_ASSIGN,
                    childNodeId, cursor.nodeId, childDepth, "EXPLORING", List.of(v), mrvCands);

            if (propagateAndSearch(config, cageByCell, nextBoard, nextDomains, steps, metrics, childNodeId, cursor.nodeId, childDepth)) {
                for (int r = 0; r < n; r++) {
                    System.arraycopy(nextBoard[r], 0, board[r], 0, n);
                }
                for (int r = 0; r < n; r++) {
                    System.arraycopy(nextDomains[r], 0, domains[r], 0, n);
                }
                return true;
            }
            steps.remove(steps.size() - 1);
            metrics.record(TraceAction.BACKTRACK, bestR, bestC, v, BoundSource.MRV_BRANCH, List.of(),
                    "Branch #" + childNodeId + " ([" + (bestR + 1) + "][" + (bestC + 1) + "] = " + v
                            + ") failed. Returning to parent node to explore another candidate.",
                    board, domains, "BACKTRACK", "propagateAndSearch", LINE_BB_BACKTRACK,
                    childNodeId, cursor.nodeId, childDepth, "BACKTRACKED", List.of(), List.of(v));
        }
        return false;
    }

    private boolean propagateBounds(
            PuzzlePublicConfig config,
            CageDto[][] cageByCell,
            int[][] board,
            int[][] domains,
            Metrics metrics,
            NodeCursor cursor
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
                                            "Pruned: duplicate " + val + " in row " + (r + 1) + ".",
                                            board, domains, "BRANCH_PRUNED", "propagateBounds", LINE_PROP_LATIN,
                                            cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
                                    return false;
                                }
                                if ((domains[r][k] & bit) != 0) {
                                    domains[r][k] &= ~bit;
                                    latinElims.add(new EliminatedCandidate(r, k, List.of(val), BoundSource.LATIN_ROW_COL));
                                    if (domains[r][k] == 0) {
                                        metrics.record(TraceAction.PRUNE_BOUND, r, k, 0, BoundSource.LATIN_ROW_COL, latinElims,
                                                "Pruned: row uniqueness emptied domain at [" + (r + 1) + "][" + (k + 1) + "].",
                                                board, domains, "BRANCH_PRUNED", "propagateBounds", LINE_PROP_LATIN,
                                                cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of(val));
                                        return false;
                                    }
                                    changed = true;
                                }
                            }
                            if (k != r) {
                                if (board[k][c] == val) {
                                    metrics.record(TraceAction.PRUNE_BOUND, k, c, val, BoundSource.LATIN_ROW_COL, List.of(),
                                            "Pruned: duplicate " + val + " in column " + (c + 1) + ".",
                                            board, domains, "BRANCH_PRUNED", "propagateBounds", LINE_PROP_LATIN,
                                            cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
                                    return false;
                                }
                                if ((domains[k][c] & bit) != 0) {
                                    domains[k][c] &= ~bit;
                                    latinElims.add(new EliminatedCandidate(k, c, List.of(val), BoundSource.LATIN_ROW_COL));
                                    if (domains[k][c] == 0) {
                                        metrics.record(TraceAction.PRUNE_BOUND, k, c, 0, BoundSource.LATIN_ROW_COL, latinElims,
                                                "Pruned: column uniqueness emptied domain at [" + (k + 1) + "][" + (c + 1) + "].",
                                                board, domains, "BRANCH_PRUNED", "propagateBounds", LINE_PROP_LATIN,
                                                cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of(val));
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
                        if (metrics.isTracing()) {
                            int unitNodeId = metrics.allocateNodeId();
                            int parent = cursor.nodeId;
                            int nextDepth = cursor.depth + 1;
                            cursor.parentNodeId = parent;
                            cursor.nodeId = unitNodeId;
                            cursor.depth = nextDepth;
                            metrics.record(TraceAction.DOMAIN_REDUCTION, r, c, val, BoundSource.NAKED_SINGLE, List.of(),
                                    "Unit propagation forced naked single " + val + " at [" + (r + 1) + "][" + (c + 1) + "].",
                                    board, domains, "VALUE_ASSIGNED", "propagateBounds", LINE_PROP_NAKED_SINGLE,
                                    unitNodeId, parent, nextDepth, "VALID_CANDIDATE", List.of(val), List.of(val));
                        }
                    }
                }
            }
            if (!latinElims.isEmpty()) {
                EliminatedCandidate first = latinElims.get(0);
                metrics.record(TraceAction.DOMAIN_REDUCTION, first.row(), first.col(), 0, BoundSource.LATIN_ROW_COL, latinElims,
                        "Latin row/column uniqueness eliminated candidates across " + latinElims.size() + " cell(s).",
                        board, domains, "CANDIDATE_ELIMINATED", "propagateBounds", LINE_PROP_LATIN,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "VALID_CANDIDATE", List.of(), List.of());
            }

            // 2. Cage arithmetic bounds (Branch-and-Bound feasibility & domain narrowing)
            if ((config.gameType() == GameType.KEEN || config.gameType() == GameType.COMBINED)
                    && config.cages() != null) {
                for (CageDto cage : config.cages()) {
                    int res = applyCageBounds(board, domains, cage, n, metrics, cursor);
                    if (res < 0) return false;
                    if (res > 0) changed = true;
                }
            }

            // 3. Tower visibility prefix & completion bounds
            if ((config.gameType() == GameType.TOWERS || config.gameType() == GameType.COMBINED)
                    && config.towerClues() != null) {
                if (!checkTowerBounds(board, domains, n, config.towerClues(), metrics, cursor)) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Returns -1 if infeasible (prune), 0 if unchanged, 1 if domains narrowed.
     */
    private int applyCageBounds(
            int[][] board,
            int[][] domains,
            CageDto cage,
            int n,
            Metrics metrics,
            NodeCursor cursor
    ) {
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
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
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
                        "Pruned by cage #" + cage.id() + ": target " + target + " unavailable at ["
                                + (c.row() + 1) + "][" + (c.col() + 1) + "].",
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), maskValues(oldMask, n));
                return -1;
            }
            if (oldMask != needBit) {
                domains[c.row()][c.col()] = needBit;
                cageElims.add(new EliminatedCandidate(c.row(), c.col(), removedValues(oldMask, needBit, n), BoundSource.CAGE_BOUND));
                metrics.record(TraceAction.DOMAIN_REDUCTION, c.row(), c.col(), 0, BoundSource.CAGE_BOUND, cageElims,
                        "Cage #" + cage.id() + " narrowed cell [" + (c.row() + 1) + "][" + (c.col() + 1) + "] to {" + target + "}.",
                        board, domains, "DOMAIN_REDUCED", "applyCageBounds", LINE_CAGE_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "VALID_CANDIDATE", List.of(target), maskValues(oldMask, n));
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
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_ADD_PRUNE,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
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
                            "Pruned by cage #" + cage.id() + " ADD bound at [" + (c.row() + 1) + "][" + (c.col() + 1) + "].",
                            board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_ADD_PRUNE,
                            cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), maskValues(mask, n));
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
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_MUL_PRUNE,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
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
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_MUL_PRUNE,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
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
                            "Pruned by cage #" + cage.id() + " MUL divisor bound at [" + (c.row() + 1) + "][" + (c.col() + 1) + "].",
                            board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_MUL_PRUNE,
                            cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), maskValues(mask, n));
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
                        "Pruned by cage #" + cage.id() + " " + op + " bound at [" + (c.row() + 1) + "][" + (c.col() + 1) + "].",
                        board, domains, "BRANCH_PRUNED", "applyCageBounds", LINE_CAGE_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), maskValues(mask, n));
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
                    board, domains, "DOMAIN_REDUCED", "applyCageBounds", LINE_PROP_CAGE_LOOP,
                    cursor.nodeId, cursor.parentNodeId, cursor.depth, "VALID_CANDIDATE",
                    maskValues(domains[first.row()][first.col()], n), List.of());
            return 1;
        }
        return 0;
    }

    private boolean checkTowerBounds(
            int[][] board,
            int[][] domains,
            int n,
            TowerCluesDto clues,
            Metrics metrics,
            NodeCursor cursor
    ) {
        for (int r = 0; r < n; r++) {
            int[] row = board[r];
            int[] rowDom = domains[r];
            if (!checkLineTowerBounds(row, rowDom, n, clues.left()[r], clues.right()[r], true, r, board, domains, metrics, cursor)) {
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
            if (!checkLineTowerBounds(col, colDom, n, clues.top()[c], clues.bottom()[c], false, c, board, domains, metrics, cursor)) {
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
            Metrics metrics,
            NodeCursor cursor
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
                        board, domains, "BRANCH_PRUNED", "checkTowerBounds", LINE_TOWER_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
                return false;
            }
            if (backwardClue > 0 && PuzzleGeneratorService.countVisibleReversed(line) != backwardClue) {
                metrics.record(TraceAction.PRUNE_BOUND, isRow ? lineIndex : n - 1, isRow ? n - 1 : lineIndex, 0,
                        BoundSource.TOWER_BOUND, List.of(),
                        "Pruned by tower " + (isRow ? "right" : "bottom") + " clue " + backwardClue
                                + " on " + (isRow ? "row " : "column ") + (lineIndex + 1) + ".",
                        board, domains, "BRANCH_PRUNED", "checkTowerBounds", LINE_TOWER_BOUNDS,
                        cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
                return false;
            }
            return true;
        }
        if (forwardClue > 0 && !checkDirectedPrefixBound(line, n, forwardClue, true, isRow, lineIndex, board, domains, metrics, cursor)) {
            return false;
        }
        if (backwardClue > 0 && !checkDirectedPrefixBound(line, n, backwardClue, false, isRow, lineIndex, board, domains, metrics, cursor)) {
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
            Metrics metrics,
            NodeCursor cursor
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
                    board, domains, "BRANCH_PRUNED", "checkDirectedPrefixBound", LINE_PREFIX_BOUND,
                    cursor.nodeId, cursor.parentNodeId, cursor.depth, "PRUNED", List.of(), List.of());
            return false;
        }
        return true;
    }

    private static List<Integer> maskValues(int mask, int n) {
        List<Integer> list = new ArrayList<>();
        for (int v = 1; v <= n; v++) {
            if ((mask & (1 << v)) != 0) list.add(v);
        }
        return list;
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

    private static final class NodeCursor {
        int nodeId;
        Integer parentNodeId;
        int depth;

        NodeCursor(int nodeId, Integer parentNodeId, int depth) {
            this.nodeId = nodeId;
            this.parentNodeId = parentNodeId;
            this.depth = depth;
        }
    }

    private static final class Metrics {
        final int maxTraceSteps;
        final List<BranchBoundTraceStep> trace;
        long nodesExplored = 0;
        long prunedBranches = 0;
        boolean traceTruncated = false;
        int nextNodeId = 1;
        int lastSolvedNodeId = 0;
        int lastSolvedDepth = 0;

        Metrics(int maxTraceSteps) {
            this.maxTraceSteps = maxTraceSteps;
            this.trace = maxTraceSteps > 0 ? new ArrayList<>() : null;
        }

        boolean isTracing() {
            return trace != null && maxTraceSteps > 0;
        }

        int allocateNodeId() {
            return nextNodeId++;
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
                int[][] domains,
                String eventType,
                String methodName,
                int lineNumber,
                Integer nodeId,
                Integer parentNodeId,
                int depth,
                String branchStatus,
                List<Integer> currentDomain,
                List<Integer> previousDomain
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
                    copyGrid(domains),
                    eventType,
                    methodName,
                    lineNumber,
                    nodeId,
                    parentNodeId,
                    depth,
                    branchStatus,
                    currentDomain,
                    previousDomain
            ));
        }
    }
}
