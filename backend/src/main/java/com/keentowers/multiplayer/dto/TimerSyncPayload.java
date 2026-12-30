package com.keentowers.multiplayer.dto;

public record TimerSyncPayload(
        boolean timerEnabled,
        Integer durationSeconds,
        long startedAtEpochMs,
        Long expiresAtEpochMs,
        long serverNowEpochMs,
        Long remainingSeconds,
        long elapsedSeconds
) {
}
