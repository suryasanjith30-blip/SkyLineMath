package com.keentowers.multiplayer.service;

import com.keentowers.multiplayer.config.MultiplayerProperties;
import com.keentowers.multiplayer.domain.entity.MultiplayerMatch;
import com.keentowers.multiplayer.domain.entity.MultiplayerRoom;
import com.keentowers.multiplayer.domain.entity.RoomPlayer;
import com.keentowers.multiplayer.domain.enums.ConnectionStatus;
import com.keentowers.multiplayer.domain.enums.MatchStatus;
import com.keentowers.multiplayer.domain.enums.RoomStatus;
import com.keentowers.multiplayer.repository.MultiplayerMatchRepository;
import com.keentowers.multiplayer.repository.MultiplayerRoomRepository;
import com.keentowers.multiplayer.repository.RoomPlayerRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Component
public class MatchLifecycleScheduler {

    private final MultiplayerMatchRepository matchRepository;
    private final MultiplayerRoomRepository roomRepository;
    private final RoomPlayerRepository playerRepository;
    private final MatchService matchService;
    private final MultiplayerMapper mapper;
    private final MultiplayerProperties properties;

    public MatchLifecycleScheduler(
            MultiplayerMatchRepository matchRepository,
            MultiplayerRoomRepository roomRepository,
            RoomPlayerRepository playerRepository,
            MatchService matchService,
            MultiplayerMapper mapper,
            MultiplayerProperties properties
    ) {
        this.matchRepository = matchRepository;
        this.roomRepository = roomRepository;
        this.playerRepository = playerRepository;
        this.matchService = matchService;
        this.mapper = mapper;
        this.properties = properties;
    }

    @Scheduled(fixedRateString = "${app.multiplayer.timer-tick-ms:1000}")
    @Transactional(readOnly = true)
    public void tickActiveMatchTimers() {
        Instant now = Instant.now();
        List<MultiplayerMatch> activeMatches = matchRepository.findByMatchStatus(MatchStatus.IN_PROGRESS);
        for (MultiplayerMatch match : activeMatches) {
            if (match.isTimerEnabled() && match.getExpiresAt() != null && !now.isBefore(match.getExpiresAt())) {
                matchService.expireTimedMatch(match.getId());
            } else {
                String roomCode = match.getRoom().getRoomCode();
                matchService.broadcastEvent(roomCode, "TIMER_SYNC", mapper.toTimerSync(match, now));
            }
        }
    }

    @Scheduled(fixedRate = 5000)
    public void cleanupExpiredRoomsAndDisconnectedPlayers() {
        Instant now = Instant.now();

        List<MultiplayerRoom> expiredWaitingRooms = roomRepository.findExpiredRooms(RoomStatus.WAITING, now);
        for (MultiplayerRoom room : expiredWaitingRooms) {
            matchService.expireWaitingRoom(room.getId());
        }

        Instant disconnectCutoff = now.minusSeconds(properties.getDisconnectGraceSeconds());
        List<RoomPlayer> timedOutPlayers = playerRepository.findTimedOutDisconnectedPlayers(
                ConnectionStatus.DISCONNECTED, disconnectCutoff);
        for (RoomPlayer player : timedOutPlayers) {
            matchService.handleDisconnectTimeout(player.getId());
        }
    }
}
