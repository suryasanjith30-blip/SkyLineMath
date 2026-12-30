package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import com.keentowers.multiplayer.domain.enums.MatchOutcome;
import com.keentowers.multiplayer.domain.enums.WinReason;

import java.math.BigDecimal;

public record MatchResultDto(
        Long matchId,
        String roomCode,
        GameType gameType,
        int gridSize,
        Difficulty difficulty,
        boolean timerEnabled,
        Integer timerDurationSeconds,
        MatchOutcome outcome,
        WinReason winReason,
        Integer winnerSlot,
        String winnerName,
        String player1Name,
        int player1CorrectCells,
        BigDecimal player1CompletionPct,
        Long player1CompletionTimeMs,
        String player2Name,
        int player2CorrectCells,
        BigDecimal player2CompletionPct,
        Long player2CompletionTimeMs,
        int totalCells,
        long matchDurationMs,
        int[][] solution,
        long createdAtEpochMs
) {
}
