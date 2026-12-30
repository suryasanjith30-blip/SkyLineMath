package com.keentowers.multiplayer.security;

import com.keentowers.multiplayer.service.MatchService;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
public class WebSocketSessionEventListener {

    private final MatchService matchService;

    public WebSocketSessionEventListener(MatchService matchService) {
        this.matchService = matchService;
    }

    @EventListener
    public void handleSessionConnected(SessionConnectedEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        if (accessor.getUser() instanceof RoomPrincipal principal) {
            matchService.handleWebSocketConnect(accessor.getSessionId(), principal);
        }
    }

    @EventListener
    public void handleSessionDisconnect(SessionDisconnectEvent event) {
        matchService.handleWebSocketDisconnect(event.getSessionId());
    }
}
