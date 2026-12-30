package com.keentowers.multiplayer.puzzle;

import java.math.BigDecimal;
import java.util.List;

public record BoardValidationResult(
        boolean validCompleted,
        int filledCells,
        int correctCells,
        int totalCells,
        BigDecimal completionPercentage,
        List<CellCoord> errorCells,
        int errorCount,
        String feedbackMessage
) {
}
