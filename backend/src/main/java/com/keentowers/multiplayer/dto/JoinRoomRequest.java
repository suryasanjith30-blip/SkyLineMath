package com.keentowers.multiplayer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record JoinRoomRequest(
        @NotBlank(message = "Player name is required")
        @Size(min = 1, max = 64, message = "Player name must be 1 to 64 characters")
        String playerName
) {
}
