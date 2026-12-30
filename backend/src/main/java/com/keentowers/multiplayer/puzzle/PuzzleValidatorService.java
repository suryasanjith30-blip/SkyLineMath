package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.CageOperation;
import com.keentowers.multiplayer.domain.enums.GameType;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Service
public class PuzzleValidatorService {

    public BoardValidationResult validate(PuzzlePublicConfig config, int[][] solution, int[][] board) {
        int n = config.gridSize();
        int totalCells = n * n;
        if (board == null || board.length != n) {
            throw new IllegalArgumentException("Board dimensions do not match puzzle grid size " + n);
        }

        Set<CellCoord> errorSet = new LinkedHashSet<>();
        int filledCells = 0;
        int correctCells = 0;

        for (int r = 0; r < n; r++) {
            if (board[r] == null || board[r].length != n) {
                throw new IllegalArgumentException("Board row " + r + " does not match grid size " + n);
            }
            for (int c = 0; c < n; c++) {
                int val = board[r][c];
                if (val < 0 || val > n) {
                    errorSet.add(new CellCoord(r, c));
                } else if (val > 0) {
                    filledCells++;
                    if (val == solution[r][c]) {
                        correctCells++;
                    }
                }
            }
        }

        boolean hasLineDuplicates = false;
        for (int i = 0; i < n; i++) {
            hasLineDuplicates |= markRowDuplicates(board, i, n, errorSet);
            hasLineDuplicates |= markColDuplicates(board, i, n, errorSet);
        }

        boolean cageViolation = false;
        if ((config.gameType() == GameType.KEEN || config.gameType() == GameType.COMBINED)
                && config.cages() != null) {
            for (CageDto cage : config.cages()) {
                if (isCageComplete(board, cage) && !isCageSatisfied(board, cage)) {
                    cageViolation = true;
                    errorSet.addAll(cage.cells());
                }
            }
        }

        boolean towerViolation = false;
        if ((config.gameType() == GameType.TOWERS || config.gameType() == GameType.COMBINED)
                && config.towerClues() != null) {
            towerViolation = checkTowerClues(board, n, config.towerClues(), errorSet);
        }

        boolean allFilled = (filledCells == totalCells);
        boolean validCompleted = allFilled && !hasLineDuplicates && !cageViolation && !towerViolation && errorSet.isEmpty();

        if (validCompleted) {
            correctCells = totalCells;
        }

        BigDecimal pct = BigDecimal.valueOf(correctCells * 100.0 / totalCells)
                .setScale(2, RoundingMode.HALF_UP);

        String message;
        if (validCompleted) {
            message = "Puzzle solved and verified on the server!";
        } else if (!errorSet.isEmpty()) {
            message = errorSet.size() + " cell(s) have rule conflicts.";
        } else if (allFilled) {
            message = "Board is full but contains rule violations.";
        } else {
            message = filledCells + " of " + totalCells + " cells filled.";
        }

        List<CellCoord> errorCells = new ArrayList<>(errorSet);
        return new BoardValidationResult(
                validCompleted,
                filledCells,
                correctCells,
                totalCells,
                pct,
                errorCells,
                errorCells.size(),
                message
        );
    }

    private boolean markRowDuplicates(int[][] board, int row, int n, Set<CellCoord> errorSet) {
        Map<Integer, List<CellCoord>> seen = new HashMap<>();
        for (int c = 0; c < n; c++) {
            int val = board[row][c];
            if (val >= 1 && val <= n) {
                seen.computeIfAbsent(val, k -> new ArrayList<>()).add(new CellCoord(row, c));
            }
        }
        boolean found = false;
        for (List<CellCoord> coords : seen.values()) {
            if (coords.size() > 1) {
                found = true;
                errorSet.addAll(coords);
            }
        }
        return found;
    }

    private boolean markColDuplicates(int[][] board, int col, int n, Set<CellCoord> errorSet) {
        Map<Integer, List<CellCoord>> seen = new HashMap<>();
        for (int r = 0; r < n; r++) {
            int val = board[r][col];
            if (val >= 1 && val <= n) {
                seen.computeIfAbsent(val, k -> new ArrayList<>()).add(new CellCoord(r, col));
            }
        }
        boolean found = false;
        for (List<CellCoord> coords : seen.values()) {
            if (coords.size() > 1) {
                found = true;
                errorSet.addAll(coords);
            }
        }
        return found;
    }

    private boolean isCageComplete(int[][] board, CageDto cage) {
        for (CellCoord cell : cage.cells()) {
            if (board[cell.row()][cell.col()] == 0) {
                return false;
            }
        }
        return true;
    }

    private boolean isCageSatisfied(int[][] board, CageDto cage) {
        List<CellCoord> cells = cage.cells();
        if (cells.isEmpty()) return true;
        CageOperation op = cage.operation();
        if (op == CageOperation.NONE || cells.size() == 1) {
            return board[cells.get(0).row()][cells.get(0).col()] == cage.target();
        }
        if (op == CageOperation.ADD) {
            int sum = 0;
            for (CellCoord c : cells) sum += board[c.row()][c.col()];
            return sum == cage.target();
        }
        if (op == CageOperation.MUL) {
            int prod = 1;
            for (CellCoord c : cells) prod *= board[c.row()][c.col()];
            return prod == cage.target();
        }
        if (op == CageOperation.SUB && cells.size() == 2) {
            int a = board[cells.get(0).row()][cells.get(0).col()];
            int b = board[cells.get(1).row()][cells.get(1).col()];
            return Math.abs(a - b) == cage.target();
        }
        if (op == CageOperation.DIV && cells.size() == 2) {
            int a = board[cells.get(0).row()][cells.get(0).col()];
            int b = board[cells.get(1).row()][cells.get(1).col()];
            int max = Math.max(a, b);
            int min = Math.min(a, b);
            return min != 0 && max % min == 0 && (max / min) == cage.target();
        }
        return false;
    }

    private boolean checkTowerClues(int[][] board, int n, TowerCluesDto clues, Set<CellCoord> errorSet) {
        boolean violation = false;
        for (int r = 0; r < n; r++) {
            int[] row = board[r];
            if (isCompleteDistinctLine(row, n)) {
                int leftClue = clues.left() != null ? clues.left()[r] : 0;
                int rightClue = clues.right() != null ? clues.right()[r] : 0;
                if ((leftClue > 0 && PuzzleGeneratorService.countVisible(row) != leftClue)
                        || (rightClue > 0 && PuzzleGeneratorService.countVisibleReversed(row) != rightClue)) {
                    violation = true;
                    for (int c = 0; c < n; c++) {
                        errorSet.add(new CellCoord(r, c));
                    }
                }
            }
        }
        for (int c = 0; c < n; c++) {
            int[] col = new int[n];
            for (int r = 0; r < n; r++) col[r] = board[r][c];
            if (isCompleteDistinctLine(col, n)) {
                int topClue = clues.top() != null ? clues.top()[c] : 0;
                int bottomClue = clues.bottom() != null ? clues.bottom()[c] : 0;
                if ((topClue > 0 && PuzzleGeneratorService.countVisible(col) != topClue)
                        || (bottomClue > 0 && PuzzleGeneratorService.countVisibleReversed(col) != bottomClue)) {
                    violation = true;
                    for (int r = 0; r < n; r++) {
                        errorSet.add(new CellCoord(r, c));
                    }
                }
            }
        }
        return violation;
    }

    private boolean isCompleteDistinctLine(int[] line, int n) {
        boolean[] seen = new boolean[n + 1];
        for (int v : line) {
            if (v < 1 || v > n || seen[v]) {
                return false;
            }
            seen[v] = true;
        }
        return true;
    }
}
