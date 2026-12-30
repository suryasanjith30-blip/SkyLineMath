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

    public record SolveOutcome(
            boolean solved,
            int[][] board,
            long nodesVisited,
            long elapsedMs
    ) {
    }

    public SolveOutcome solve(PuzzlePublicConfig config) {
        long startNs = System.nanoTime();
        State state = new State(config);
        boolean solved = backtrack(state, 0);
        long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
        return new SolveOutcome(solved, solved ? state.copyBoard() : null, state.nodesVisited, elapsedMs);
    }

    public int countSolutions(PuzzlePublicConfig config, int limit) {
        State state = new State(config);
        return countBacktrack(state, 0, limit);
    }

    private boolean backtrack(State s, int idx) {
        if (idx == s.totalCells) {
            return true;
        }
        int r = idx / s.n;
        int c = idx % s.n;
        if (s.fixed[r][c]) {
            return backtrack(s, idx + 1);
        }

        int usedMask = s.rowUsed[r] | s.colUsed[c];
        for (int v = 1; v <= s.n; v++) {
            int bit = 1 << v;
            if ((usedMask & bit) != 0) {
                continue;
            }
            s.nodesVisited++;
            s.place(r, c, v);
            if (isLocalConsistent(s, r, c) && backtrack(s, idx + 1)) {
                return true;
            }
            s.remove(r, c, v);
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
            if (isLocalConsistent(s, r, c)) {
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

    private boolean isLocalConsistent(State s, int r, int c) {
        if ((s.gameType == GameType.KEEN || s.gameType == GameType.COMBINED) && s.cageByCell[r][c] != null) {
            if (!checkCagePartialOrFull(s.board, s.cageByCell[r][c])) {
                return false;
            }
        }
        if ((s.gameType == GameType.TOWERS || s.gameType == GameType.COMBINED) && s.clues != null) {
            if (s.rowFilled[r] == s.n) {
                int left = s.clues.left() != null ? s.clues.left()[r] : 0;
                int right = s.clues.right() != null ? s.clues.right()[r] : 0;
                if (left > 0 && PuzzleGeneratorService.countVisible(s.board[r]) != left) return false;
                if (right > 0 && PuzzleGeneratorService.countVisibleReversed(s.board[r]) != right) return false;
            }
            if (s.colFilled[c] == s.n) {
                int top = s.clues.top() != null ? s.clues.top()[c] : 0;
                int bottom = s.clues.bottom() != null ? s.clues.bottom()[c] : 0;
                int[] col = new int[s.n];
                for (int i = 0; i < s.n; i++) col[i] = s.board[i][c];
                if (top > 0 && PuzzleGeneratorService.countVisible(col) != top) return false;
                if (bottom > 0 && PuzzleGeneratorService.countVisibleReversed(col) != bottom) return false;
            }
        }
        return true;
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
        long nodesVisited = 0;

        State(PuzzlePublicConfig config) {
            this.n = config.gridSize();
            this.totalCells = n * n;
            this.gameType = config.gameType();
            this.clues = config.towerClues();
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
