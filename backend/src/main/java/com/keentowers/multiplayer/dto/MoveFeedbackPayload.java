package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.puzzle.CellCoord;

import java.util.List;

public record MoveFeedbackPayload(
        boolean accepted,
        int row,
        int col,
        int value,
        int[][] board,
        List<CellCoord> errorCells,
        PlayerProgressPublicDto yourProgress,
        String message
) {
}
