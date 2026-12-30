package com.keentowers.multiplayer.security;

import com.keentowers.multiplayer.domain.entity.RoomPlayer;
import com.keentowers.multiplayer.domain.enums.ConnectionStatus;
import com.keentowers.multiplayer.exception.UnauthorizedRoomAccessException;
import com.keentowers.multiplayer.repository.RoomPlayerRepository;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;

@Service
public class RoomAuthService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final RoomPlayerRepository roomPlayerRepository;

    public RoomAuthService(RoomPlayerRepository roomPlayerRepository) {
        this.roomPlayerRepository = roomPlayerRepository;
    }

    public String generatePlayerToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public RoomPlayer requireRoomMember(String roomCode, String playerToken) {
        if (roomCode == null || roomCode.isBlank() || playerToken == null || playerToken.isBlank()) {
            throw new UnauthorizedRoomAccessException("Missing room membership credentials.");
        }
        String normalizedCode = roomCode.trim().toUpperCase(Locale.ROOT);
        RoomPlayer player = roomPlayerRepository.findByRoomRoomCodeAndPlayerToken(normalizedCode, playerToken.trim())
                .orElseThrow(() -> new UnauthorizedRoomAccessException("Invalid or unauthorized room player token."));
        if (player.getConnectionStatus() == ConnectionStatus.LEFT) {
            throw new UnauthorizedRoomAccessException("Player has already left this room.");
        }
        return player;
    }

    public RoomPrincipal authenticateStompConnect(String roomCode, String playerToken) {
        RoomPlayer player = requireRoomMember(roomCode, playerToken);
        return new RoomPrincipal(
                player.getRoom().getRoomCode(),
                player.getRoom().getId(),
                player.getId(),
                player.getPlayerSlot(),
                player.getPlayerName(),
                player.getPlayerToken()
        );
    }
}
