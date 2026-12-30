package com.keentowers.multiplayer.security;

import java.security.Principal;

public class RoomPrincipal implements Principal {
    private final String roomCode;
    private final Long roomId;
    private final Long playerId;
    private final int playerSlot;
    private final String playerName;
    private final String playerToken;

    public RoomPrincipal(
            String roomCode,
            Long roomId,
            Long playerId,
            int playerSlot,
            String playerName,
            String playerToken
    ) {
        this.roomCode = roomCode;
        this.roomId = roomId;
        this.playerId = playerId;
        this.playerSlot = playerSlot;
        this.playerName = playerName;
        this.playerToken = playerToken;
    }

    @Override
    public String getName() {
        return playerToken;
    }

    public String getRoomCode() { return roomCode; }
    public Long getRoomId() { return roomId; }
    public Long getPlayerId() { return playerId; }
    public int getPlayerSlot() { return playerSlot; }
    public String getPlayerName() { return playerName; }
    public String getPlayerToken() { return playerToken; }
}
