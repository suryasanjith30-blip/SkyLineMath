package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.domain.enums.ConnectionStatus;

import java.math.BigDecimal;

/**
 * Sanitized player progress visible to both participants.
 * Never exposes the player's actual board cell values.
 */
public record PlayerProgressPublicDto(
        int slot,
        String name,
        ConnectionStatus connectionStatus,
        int filledCells,
        int correctCells,
        int totalCells,
        BigDecimal completionPercentage,
        int errorCount,
        int hintsUsed,
        boolean completed,
        Long completionTimeMs
) {
}
