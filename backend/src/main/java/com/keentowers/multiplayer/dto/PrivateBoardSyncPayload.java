package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.puzzle.CellCoord;
import com.keentowers.multiplayer.puzzle.PuzzlePublicConfig;

import java.util.List;

public record PrivateBoardSyncPayload(
        Long matchId,
        String roomCode,
        int yourSlot,
        RoomSnapshotDto room,
        PuzzlePublicConfig puzzle,
        int[][] yourBoard,
        List<CellCoord> errorCells,
        PlayerProgressPublicDto yourProgress,
        PlayerProgressPublicDto opponentProgress,
        TimerSyncPayload timer,
        MatchResultDto result
) {
}
