package com.keentowers.multiplayer.dto;

public record RoomJoinedResponse(
        String roomCode,
        int playerSlot,
        String playerToken,
        String playerName,
        RoomSnapshotDto room
) {
}
