package com.keentowers.multiplayer.controller;

import com.keentowers.multiplayer.dto.*;
import com.keentowers.multiplayer.service.MatchService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/multiplayer")
public class MultiplayerRoomController {

    private final MatchService matchService;

    public MultiplayerRoomController(MatchService matchService) {
        this.matchService = matchService;
    }

    @PostMapping("/rooms")
    public ResponseEntity<RoomJoinedResponse> createRoom(@Valid @RequestBody CreateRoomRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(matchService.createRoom(request));
    }

    @PostMapping("/rooms/{roomCode}/join")
    public ResponseEntity<RoomJoinedResponse> joinRoom(
            @PathVariable String roomCode,
            @Valid @RequestBody JoinRoomRequest request
    ) {
        return ResponseEntity.ok(matchService.joinRoom(roomCode, request));
    }

    @GetMapping("/rooms/{roomCode}")
    public ResponseEntity<RoomSnapshotDto> getRoom(@PathVariable String roomCode) {
        return ResponseEntity.ok(matchService.getRoomSnapshot(roomCode));
    }

    @PostMapping("/rooms/{roomCode}/reconnect")
    public ResponseEntity<PrivateBoardSyncPayload> reconnect(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken
    ) {
        return ResponseEntity.ok(matchService.reconnectAndSync(roomCode, playerToken));
    }

    @GetMapping("/rooms/{roomCode}/sync")
    public ResponseEntity<PrivateBoardSyncPayload> syncBoard(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken
    ) {
        return ResponseEntity.ok(matchService.reconnectAndSync(roomCode, playerToken));
    }

    @PostMapping("/rooms/{roomCode}/ready")
    public ResponseEntity<RoomSnapshotDto> setReady(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken,
            @RequestBody ReadyRequest request
    ) {
        return ResponseEntity.ok(matchService.setReady(roomCode, playerToken, request.ready()));
    }

    @PostMapping("/rooms/{roomCode}/moves")
    public ResponseEntity<MoveFeedbackPayload> submitMove(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken,
            @Valid @RequestBody MoveRequest request
    ) {
        return ResponseEntity.ok(matchService.submitMove(roomCode, playerToken, request));
    }

    @PostMapping("/rooms/{roomCode}/submit")
    public ResponseEntity<MoveFeedbackPayload> submitBoard(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken,
            @Valid @RequestBody SubmitBoardRequest request
    ) {
        return ResponseEntity.ok(matchService.submitFullBoard(roomCode, playerToken, request));
    }

    @PostMapping("/rooms/{roomCode}/hint")
    public ResponseEntity<MoveFeedbackPayload> requestHint(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken,
            @RequestBody(required = false) HintRequest request
    ) {
        return ResponseEntity.ok(matchService.requestHint(roomCode, playerToken, request));
    }

    @PostMapping("/rooms/{roomCode}/leave")
    public ResponseEntity<Void> leaveRoom(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken
    ) {
        matchService.leaveRoom(roomCode, playerToken);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/rooms/{roomCode}/rematch")
    public ResponseEntity<RoomSnapshotDto> requestRematch(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken
    ) {
        return ResponseEntity.ok(matchService.requestRematch(roomCode, playerToken));
    }

    @GetMapping("/rooms/{roomCode}/rematch")
    public ResponseEntity<RoomJoinedResponse> fetchRematchCredentials(
            @PathVariable String roomCode,
            @RequestHeader("X-Player-Token") String playerToken
    ) {
        return ResponseEntity.ok(matchService.fetchRematchCredentials(roomCode, playerToken));
    }

    @GetMapping("/history")
    public ResponseEntity<List<MatchResultDto>> getMatchHistory(
            @RequestParam(defaultValue = "20") int limit
    ) {
        return ResponseEntity.ok(matchService.getMatchHistory(limit));
    }
}
