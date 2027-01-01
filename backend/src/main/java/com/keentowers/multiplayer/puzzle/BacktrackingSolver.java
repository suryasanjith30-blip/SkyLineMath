package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.CageOperation;
import com.keentowers.multiplayer.domain.enums.GameType;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Recursive Backtracking solver for KEEN, TOWERS, and COMBINED puzzles.
 */
@Service
public class BacktrackingSolver {

    public static final int DEFAULT_MAX_TRACE_STEPS = 1500;

    // Exact 1-based line numbers in this source file for synchronized code highlighting
    private static final int LINE_BT_BASE = 113;
    private static final int LINE_BT_CELL_SELECT = 117;
    private static final int LINE_BT_CANDIDATE_LOOP = 128;
    private static final int LINE_BT_CONSISTENCY_CHECK = 141;
    private static final int LINE_BT_RECURSE = 147;
    private static final int LINE_BT_BACKTRACK_REMOVE = 151;
    private static final int LINE_BT_SOLVED = 92;
    private static final int LINE_CONSISTENT_CAGE = 202;
    private static final int LINE_CONSISTENT_TOWER = 214;
    private static final int LINE_CHECK_CAGE = 253;
    private static final int LINE_PLACE = 380;
    private static final int LINE_REMOVE = 389;

    public enum TraceAction {
        TEST_CANDIDATE,
        PLACE_ACCEPTED,
        REJECT_CONSTRAINT,
        BACKTRACK_REMOVE,
        SOLUTION_FOUND
    }

    public record BacktrackingTraceStep(
            int stepIndex,
            TraceAction action,
            int row,
            int col,
            int value,
            String reason,
            int[][] boardSnapshot,
            String eventType,
            String methodName,
            int lineNumber,
            Integer nodeId,
            Integer parentNodeId,
            int depth,
            String branchStatus
    ) {
    }

    public record SolveOutcome(
            boolean solved,
            int[][] board,
            long nodesVisited,
            long elapsedMs
    ) {
    }

    public record SolveTraceOutcome(
            boolean solved,
            int[][] board,
            long nodesVisited,
            long elapsedMs,
            boolean traceTruncated,
            List<BacktrackingTraceStep> steps
    ) {
    }

    public SolveOutcome solve(PuzzlePublicConfig config) {
        long startNs = System.nanoTime();
        State state = new State(config, 0);
        boolean solved = backtrack(state, 0, 0, 0);
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        return new SolveOutcome(solved, solved ? state.copyBoard() : null, state.nodesVisited, elapsedMs);
    }

    public SolveTraceOutcome solveWithTrace(PuzzlePublicConfig config, int maxTraceSteps) {
        int cap = maxTraceSteps > 0 ? Math.min(maxTraceSteps, 5000) : DEFAULT_MAX_TRACE_STEPS;
        long startNs = System.nanoTime();
        State state = new State(config, cap);
        state.record(TraceAction.TEST_CANDIDATE, -1, -1, 0,
                "Initialized Root node. Starting row-major DFS backtracking traversal.",
                "ROOT_INIT", "backtrack", LINE_BT_BASE, 0, null, 0, "EXPLORING");
        boolean solved = backtrack(state, 0, 0, 0);
        if (solved) {
            state.record(TraceAction.SOLUTION_FOUND, -1, -1, 0,
                    "Backtracking found a valid complete solution!",
                    "SOLUTION_FOUND", "backtrack", LINE_BT_SOLVED, state.lastAcceptedNodeId, null, state.lastDepth, "SOLUTION_PATH");
        }
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        return new SolveTraceOutcome(
                solved,
                solved ? state.copyBoard() : null,
                state.nodesVisited,
                elapsedMs,
                state.traceTruncated,
                state.trace
        );
    }

    public int countSolutions(PuzzlePublicConfig config, int limit) {
        State state = new State(config, 0);
        return countBacktrack(state, 0, limit);
    }

    private boolean backtrack(State s, int idx, int parentNodeId, int depth) {
        if (idx == s.totalCells) {
            return true;
        }
        int r = idx / s.n;
        int c = idx % s.n;
        if (s.fixed[r][c]) {
            return backtrack(s, idx + 1, parentNodeId, depth);
        }

        s.record(TraceAction.TEST_CANDIDATE, r, c, 0,
                "Row-major traversal selected cell [" + (r + 1) + "][" + (c + 1) + "]. Generating candidates 1.." + s.n + ".",
                "CELL_SELECTED", "backtrack", LINE_BT_CELL_SELECT, parentNodeId, null, depth, "EXPLORING");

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
            s.record(TraceAction.TEST_CANDIDATE, r, c, v,
                    "Trying candidate " + v + " at cell [" + (r + 1) + "][" + (c + 1) + "].",
                    "CANDIDATE_TRIED", "place", LINE_PLACE, childNodeId, parentNodeId, childDepth, "EXPLORING");

            ConsistencyViolation violation = checkLocalConsistencyReason(s, r, c);
            if (violation == null) {
                s.lastAcceptedNodeId = childNodeId;
                s.lastDepth = childDepth;
                s.record(TraceAction.PLACE_ACCEPTED, r, c, v,
                        "All constraints satisfied for " + v + " at [" + (r + 1) + "][" + (c + 1) + "]. Recursing deeper (DFS).",
                        "VALUE_PLACED", "backtrack", LINE_BT_RECURSE, childNodeId, parentNodeId, childDepth, "VALID_CANDIDATE");
                if (backtrack(s, idx + 1, childNodeId, childDepth)) {
                    return true;
                }
                s.remove(r, c, v);
                s.record(TraceAction.BACKTRACK_REMOVE, r, c, v,
                        "Deeper branch failed. Backtracking: removed " + v + " from [" + (r + 1) + "][" + (c + 1) + "].",
                        "BACKTRACK", "remove", LINE_REMOVE, childNodeId, parentNodeId, childDepth, "BACKTRACKED");
            } else {
                s.record(TraceAction.REJECT_CONSTRAINT, r, c, v,
                        "Rejected candidate " + v + " at [" + (r + 1) + "][" + (c + 1) + "]: " + violation.message,
                        "CONSTRAINT_CHECKED", violation.methodName, violation.lineNumber, childNodeId, parentNodeId, childDepth, "REJECTED");
                s.remove(r, c, v);
            }
        }
        return false;
    }

    private int countBacktrack(State s, int idx, int limit) {
        if (idx == s.totalCells) {
            return 1;
        }
        int r = idx / s.n;
        int c = idx % s.n;
        if (s.fixed[r][c]) {
            return countBacktrack(s, idx + 1, limit);
        }

        int found = 0;
        int usedMask = s.rowUsed[r] | s.colUsed[c];
        for (int v = 1; v <= s.n; v++) {
            int bit = 1 << v;
            if ((usedMask & bit) != 0) {
                continue;
            }
            s.nodesVisited++;
            s.place(r, c, v);
            if (checkLocalConsistencyReason(s, r, c) == null) {
                found += countBacktrack(s, idx + 1, limit - found);
                if (found >= limit) {
                    s.remove(r, c, v);
                    return found;
                }
            }
            s.remove(r, c, v);
        }
        return found;
    }

    private record ConsistencyViolation(String message, String methodName, int lineNumber) {
    }

    private ConsistencyViolation checkLocalConsistencyReason(State s, int r, int c) {
        if ((s.gameType == GameType.KEEN || s.gameType == GameType.COMBINED) && s.cageByCell[r][c] != null) {
            CageDto cage = s.cageByCell[r][c];
            if (!checkCagePartialOrFull(s.board, cage)) {
                return new ConsistencyViolation(
                        "violates cage #" + cage.id() + " (" + cage.target() + " " + cage.operation() + ").",
                        "checkCagePartialOrFull",
                        LINE_CHECK_CAGE
                );
            }
        }
        if ((s.gameType == GameType.TOWERS || s.gameType == GameType.COMBINED) && s.clues != null) {
            if (s.rowFilled[r] == s.n) {
                int left = s.clues.left() != null ? s.clues.left()[r] : 0;
                int right = s.clues.right() != null ? s.clues.right()[r] : 0;
                if (left > 0 && PuzzleGeneratorService.countVisible(s.board[r]) != left) {
                    return new ConsistencyViolation(
                            "row " + (r + 1) + " fails left tower clue " + left + ".",
                            "checkLocalConsistencyReason",
                            LINE_CONSISTENT_TOWER
                    );
                }
                if (right > 0 && PuzzleGeneratorService.countVisibleReversed(s.board[r]) != right) {
                    return new ConsistencyViolation(
                            "row " + (r + 1) + " fails right tower clue " + right + ".",
                            "checkLocalConsistencyReason",
                            LINE_CONSISTENT_TOWER
                    );
                }
            }
            if (s.colFilled[c] == s.n) {
                int top = s.clues.top() != null ? s.clues.top()[c] : 0;
                int bottom = s.clues.bottom() != null ? s.clues.bottom()[c] : 0;
                int[] col = new int[s.n];
                for (int i = 0; i < s.n; i++) col[i] = s.board[i][c];
                if (top > 0 && PuzzleGeneratorService.countVisible(col) != top) {
                    return new ConsistencyViolation(
                            "column " + (c + 1) + " fails top tower clue " + top + ".",
                            "checkLocalConsistencyReason",
                            LINE_CONSISTENT_TOWER
                    );
                }
                if (bottom > 0 && PuzzleGeneratorService.countVisibleReversed(col) != bottom) {
                    return new ConsistencyViolation(
                            "column " + (c + 1) + " fails bottom tower clue " + bottom + ".",
                            "checkLocalConsistencyReason",
                            LINE_CONSISTENT_TOWER
                    );
                }
            }
        }
        return null;
    }

    static boolean checkCagePartialOrFull(int[][] board, CageDto cage) {
        List<CellCoord> cells = cage.cells();
        int filled = 0;
        int sum = 0;
        int prod = 1;
        List<Integer> vals = new ArrayList<>(cells.size());
        for (CellCoord cell : cells) {
            int v = board[cell.row()][cell.col()];
            if (v > 0) {
                filled++;
                sum += v;
                prod *= v;
                vals.add(v);
            }
        }
        boolean complete = (filled == cells.size());
        CageOperation op = cage.operation();
        int target = cage.target();

        return switch (op) {
            case NONE -> !complete || vals.get(0) == target;
            case ADD -> complete ? (sum == target) : (sum < target);
            case MUL -> complete ? (prod == target) : (target % prod == 0);
            case SUB -> !complete || Math.abs(vals.get(0) - vals.get(1)) == target;
            case DIV -> {
                if (!complete) yield true;
                int max = Math.max(vals.get(0), vals.get(1));
                int min = Math.min(vals.get(0), vals.get(1));
                yield min != 0 && max % min == 0 && (max / min) == target;
            }
        };
    }

    private static final class State {
        final int n;
        final int totalCells;
        final GameType gameType;
        final TowerCluesDto clues;
        final CageDto[][] cageByCell;
        final int[][] board;
        final boolean[][] fixed;
        final int[] rowUsed;
        final int[] colUsed;
        final int[] rowFilled;
        final int[] colFilled;
        final int maxTraceSteps;
        final List<BacktrackingTraceStep> trace;
        boolean traceTruncated = false;
        long nodesVisited = 0;
        int nextNodeId = 1;
        int lastAcceptedNodeId = 0;
        int lastDepth = 0;

        State(PuzzlePublicConfig config, int maxTraceSteps) {
            this.n = config.gridSize();
            this.totalCells = n * n;
            this.gameType = config.gameType();
            this.clues = config.towerClues();
            this.maxTraceSteps = maxTraceSteps;
            this.trace = maxTraceSteps > 0 ? new ArrayList<>() : null;
            this.cageByCell = new CageDto[n][n];
            if (config.cages() != null) {
                for (CageDto cage : config.cages()) {
                    for (CellCoord cell : cage.cells()) {
                        cageByCell[cell.row()][cell.col()] = cage;
                    }
                }
            }
            this.board = new int[n][n];
            this.fixed = new boolean[n][n];
            this.rowUsed = new int[n];
            this.colUsed = new int[n];
            this.rowFilled = new int[n];
            this.colFilled = new int[n];

            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    int val = config.initialGrid()[r][c];
                    if (val > 0) {
                        fixed[r][c] = true;
                        place(r, c, val);
                    }
                }
            }
        }

        int allocateNodeId() {
            return nextNodeId++;
        }

        void record(
                TraceAction action,
                int r,
                int c,
                int v,
                String reason,
                String eventType,
                String methodName,
                int lineNumber,
                Integer nodeId,
                Integer parentNodeId,
                int depth,
                String branchStatus
        ) {
            if (trace == null || maxTraceSteps <= 0) return;
            if (trace.size() >= maxTraceSteps) {
                traceTruncated = true;
                return;
            }
            trace.add(new BacktrackingTraceStep(
                    trace.size(),
                    action,
                    r,
                    c,
                    v,
                    reason,
                    copyBoard(),
                    eventType,
                    methodName,
                    lineNumber,
                    nodeId,
                    parentNodeId,
                    depth,
                    branchStatus
            ));
        }

        void place(int r, int c, int v) {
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
        }

        int[][] copyBoard() {
            int[][] copy = new int[n][n];
            for (int r = 0; r < n; r++) copy[r] = board[r].clone();
            return copy;
        }
    }
}
