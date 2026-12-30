package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import jakarta.validation.constraints.*;

public record CreateRoomRequest(
        @NotBlank(message = "Player name is required")
        @Size(min = 1, max = 64, message = "Player name must be 1 to 64 characters")
        String playerName,

        @NotNull(message = "Game type is required")
        GameType gameType,

        @Min(value = 4, message = "Grid size must be at least 4")
        @Max(value = 7, message = "Grid size must be at most 7")
        int gridSize,

        @NotNull(message = "Difficulty is required")
        Difficulty difficulty,

        boolean timerEnabled,

        @Min(value = 1, message = "Timer duration must be at least 1 minute")
        @Max(value = 180, message = "Timer duration must be at most 180 minutes")
        Integer timerDurationMinutes
) {
}
