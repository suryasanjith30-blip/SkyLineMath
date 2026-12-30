package com.keentowers.multiplayer.dto;

public record MatchEventPayload(
        String eventType,
        String roomCode,
        long serverNowEpochMs,
        Object payload
) {
}
