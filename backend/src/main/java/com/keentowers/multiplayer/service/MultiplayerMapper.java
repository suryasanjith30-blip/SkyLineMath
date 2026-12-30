package com.keentowers.multiplayer.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.keentowers.multiplayer.domain.entity.MultiplayerMatch;
import com.keentowers.multiplayer.domain.entity.MultiplayerMatchResult;
import com.keentowers.multiplayer.domain.entity.MultiplayerPlayerProgress;
import com.keentowers.multiplayer.domain.entity.MultiplayerRoom;
import com.keentowers.multiplayer.domain.entity.RoomPlayer;
import com.keentowers.multiplayer.dto.*;
import com.keentowers.multiplayer.puzzle.PuzzlePublicConfig;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Component
public class MultiplayerMapper {

    private final ObjectMapper objectMapper;

    public MultiplayerMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize multiplayer payload", e);
        }
    }

    public <T> T fromJson(String json, Class<T> type) {
        try {
            return objectMapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to deserialize multiplayer payload", e);
        }
    }

    public int[][] deepCopyGrid(int[][] grid) {
        int[][] copy = new int[grid.length][];
        for (int i = 0; i < grid.length; i++) {
            copy[i] = grid[i].clone();
        }
        return copy;
    }

    public RoomSnapshotDto toRoomSnapshot(MultiplayerRoom room, List<RoomPlayer> players, String rematchRoomCode) {
        List<PlayerPublicDto> playerDtos = players.stream()
                .map(p -> new PlayerPublicDto(
                        p.getPlayerSlot(),
                        p.getPlayerName(),
                        p.isHost(),
                        p.isReady(),
                        p.getConnectionStatus(),
                        p.isRematchRequested()
                ))
                .toList();

        return new RoomSnapshotDto(
                room.getRoomCode(),
                room.getGameType(),
                room.getGridSize(),
                room.getDifficulty(),
                room.getStatus(),
                room.isTimerEnabled(),
                room.getTimerDurationSeconds(),
                room.getExpiresAt().toEpochMilli(),
                playerDtos,
                rematchRoomCode
        );
    }

    public PlayerProgressPublicDto toProgressDto(MultiplayerPlayerProgress progress) {
        RoomPlayer player = progress.getRoomPlayer();
        return new PlayerProgressPublicDto(
                player.getPlayerSlot(),
                player.getPlayerName(),
                player.getConnectionStatus(),
                progress.getFilledCells(),
                progress.getCorrectCells(),
                progress.getTotalCells(),
                progress.getCompletionPercentage(),
                progress.getErrorCount(),
                progress.getHintsUsed(),
                progress.isCompleted(),
                progress.getCompletionTimeMs()
        );
    }

    public TimerSyncPayload toTimerSync(MultiplayerMatch match, Instant now) {
        long startedMs = match.getStartedAt().toEpochMilli();
        long nowMs = now.toEpochMilli();
        long elapsedSeconds = Math.max(0L, Duration.between(match.getStartedAt(), now).getSeconds());
        Long expiresMs = match.getExpiresAt() != null ? match.getExpiresAt().toEpochMilli() : null;
        Long remainingSeconds = null;
        if (match.isTimerEnabled() && match.getExpiresAt() != null) {
            long remMillis = Math.max(0L, expiresMs - nowMs);
            remainingSeconds = (remMillis + 999) / 1000;
        }
        return new TimerSyncPayload(
                match.isTimerEnabled(),
                match.getTimerDurationSeconds(),
                startedMs,
                expiresMs,
                nowMs,
                remainingSeconds,
                elapsedSeconds
        );
    }

    public MatchResultDto toResultDto(MultiplayerMatchResult r, int[][] solution) {
        Integer winnerSlot = null;
        if (r.getWinnerName() != null) {
            if (r.getOutcome().name().equals("PLAYER_1_WIN")) winnerSlot = 1;
            else if (r.getOutcome().name().equals("PLAYER_2_WIN")) winnerSlot = 2;
        }
        return new MatchResultDto(
                r.getMatch().getId(),
                r.getRoomCode(),
                r.getGameType(),
                r.getGridSize(),
                r.getDifficulty(),
                r.isTimerEnabled(),
                r.getTimerDurationSeconds(),
                r.getOutcome(),
                r.getWinReason(),
                winnerSlot,
                r.getWinnerName(),
                r.getPlayer1Name(),
                r.getPlayer1CorrectCells(),
                r.getPlayer1CompletionPct(),
                r.getPlayer1CompletionTimeMs(),
                r.getPlayer2Name(),
                r.getPlayer2CorrectCells(),
                r.getPlayer2CompletionPct(),
                r.getPlayer2CompletionTimeMs(),
                r.getTotalCells(),
                r.getMatchDurationMs(),
                solution,
                r.getCreatedAt().toEpochMilli()
        );
    }

    public PuzzlePublicConfig parsePublicConfig(MultiplayerMatch match) {
        return fromJson(match.getPuzzleConfigJson(), PuzzlePublicConfig.class);
    }

    public int[][] parseSolution(MultiplayerMatch match) {
        return fromJson(match.getSolutionJson(), int[][].class);
    }

    public int[][] parseBoardState(MultiplayerPlayerProgress progress) {
        return fromJson(progress.getBoardStateJson(), int[][].class);
    }
}
