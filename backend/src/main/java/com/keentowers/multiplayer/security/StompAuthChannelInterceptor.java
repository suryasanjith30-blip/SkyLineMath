package com.keentowers.multiplayer.security;

import com.keentowers.multiplayer.exception.UnauthorizedRoomAccessException;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private final RoomAuthService roomAuthService;

    public StompAuthChannelInterceptor(RoomAuthService roomAuthService) {
        this.roomAuthService = roomAuthService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();
        if (StompCommand.CONNECT.equals(command)) {
            String roomCode = accessor.getFirstNativeHeader("roomCode");
            String playerToken = accessor.getFirstNativeHeader("playerToken");
            RoomPrincipal principal = roomAuthService.authenticateStompConnect(roomCode, playerToken);
            accessor.setUser(principal);
            return message;
        }

        if (StompCommand.SUBSCRIBE.equals(command) || StompCommand.SEND.equals(command)) {
            if (!(accessor.getUser() instanceof RoomPrincipal principal)) {
                throw new UnauthorizedRoomAccessException("Unauthenticated STOMP session.");
            }
            String destination = accessor.getDestination();
            if (destination != null) {
                if (destination.startsWith("/topic/room/")) {
                    String targetRoom = extractRoomCode(destination, "/topic/room/");
                    verifyRoomMatch(principal, targetRoom);
                } else if (destination.startsWith("/app/room/")) {
                    String targetRoom = extractRoomCode(destination, "/app/room/");
                    verifyRoomMatch(principal, targetRoom);
                }
            }
        }
        return message;
    }

    private String extractRoomCode(String destination, String prefix) {
        String remainder = destination.substring(prefix.length());
        int slashIdx = remainder.indexOf('/');
        return (slashIdx >= 0 ? remainder.substring(0, slashIdx) : remainder).toUpperCase(Locale.ROOT);
    }

    private void verifyRoomMatch(RoomPrincipal principal, String targetRoom) {
        if (!principal.getRoomCode().equalsIgnoreCase(targetRoom)) {
            throw new UnauthorizedRoomAccessException("Cross-room STOMP access is forbidden.");
        }
    }
}
