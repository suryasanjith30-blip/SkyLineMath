package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import com.keentowers.multiplayer.domain.enums.RoomStatus;

import java.util.List;

public record RoomSnapshotDto(
        String roomCode,
        GameType gameType,
        int gridSize,
        Difficulty difficulty,
        RoomStatus status,
        boolean timerEnabled,
        Integer timerDurationSeconds,
        long expiresAtEpochMs,
        List<PlayerPublicDto> players,
        String rematchRoomCode
) {
}
