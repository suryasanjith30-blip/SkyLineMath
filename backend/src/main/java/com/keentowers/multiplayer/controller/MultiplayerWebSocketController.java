package com.keentowers.multiplayer.controller;

import com.keentowers.multiplayer.dto.HintRequest;
import com.keentowers.multiplayer.dto.MoveRequest;
import com.keentowers.multiplayer.dto.ReadyRequest;
import com.keentowers.multiplayer.dto.SubmitBoardRequest;
import com.keentowers.multiplayer.security.RoomPrincipal;
import com.keentowers.multiplayer.service.MatchService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.Map;

@Controller
public class MultiplayerWebSocketController {

    private final MatchService matchService;

    public MultiplayerWebSocketController(MatchService matchService) {
        this.matchService = matchService;
    }

    @MessageMapping("/room/{roomCode}/ready")
    public void toggleReady(
            @DestinationVariable String roomCode,
            ReadyRequest request,
            Principal principal
    ) {
        RoomPrincipal rp = requirePrincipal(principal);
        matchService.setReady(roomCode, rp.getPlayerToken(), request != null && request.ready());
    }

    @MessageMapping("/room/{roomCode}/move")
    public void handleMove(
            @DestinationVariable String roomCode,
            MoveRequest request,
            Principal principal
    ) {
        RoomPrincipal rp = requirePrincipal(principal);
        matchService.submitMove(roomCode, rp.getPlayerToken(), request);
    }

    @MessageMapping("/room/{roomCode}/submit")
    public void handleSubmitBoard(
            @DestinationVariable String roomCode,
            SubmitBoardRequest request,
            Principal principal
    ) {
        RoomPrincipal rp = requirePrincipal(principal);
        matchService.submitFullBoard(roomCode, rp.getPlayerToken(), request);
    }

    @MessageMapping("/room/{roomCode}/hint")
    public void handleHint(
            @DestinationVariable String roomCode,
            HintRequest request,
            Principal principal
    ) {
        RoomPrincipal rp = requirePrincipal(principal);
        matchService.requestHint(roomCode, rp.getPlayerToken(), request);
    }

    @MessageMapping("/room/{roomCode}/rematch")
    public void handleRematch(
            @DestinationVariable String roomCode,
            Principal principal
    ) {
        RoomPrincipal rp = requirePrincipal(principal);
        matchService.requestRematch(roomCode, rp.getPlayerToken());
    }

    @MessageExceptionHandler
    @SendToUser("/queue/errors")
    public Map<String, String> handleStompException(Exception ex) {
        return Map.of("error", ex.getMessage() != null ? ex.getMessage() : "Unexpected error");
    }

    private RoomPrincipal requirePrincipal(Principal principal) {
        if (!(principal instanceof RoomPrincipal rp)) {
            throw new SecurityException("Unauthenticated STOMP user.");
        }
        return rp;
    }
}
