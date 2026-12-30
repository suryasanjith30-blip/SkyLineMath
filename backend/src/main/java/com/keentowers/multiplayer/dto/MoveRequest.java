package com.keentowers.multiplayer.dto;

import jakarta.validation.constraints.Min;

public record MoveRequest(
        @Min(0) int row,
        @Min(0) int col,
        @Min(0) int value
) {
}
