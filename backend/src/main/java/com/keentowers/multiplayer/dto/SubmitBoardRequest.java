package com.keentowers.multiplayer.dto;

import jakarta.validation.constraints.NotNull;

public record SubmitBoardRequest(
        @NotNull(message = "Board grid is required")
        int[][] board
) {
}
