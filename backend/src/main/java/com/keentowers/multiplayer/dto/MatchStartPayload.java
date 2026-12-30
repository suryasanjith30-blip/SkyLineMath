package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.puzzle.PuzzlePublicConfig;

import java.util.List;

public record MatchStartPayload(
        Long matchId,
        String roomCode,
        PuzzlePublicConfig puzzle,
        TimerSyncPayload timer,
        List<PlayerProgressPublicDto> players
) {
}
