package com.keentowers.multiplayer.repository;

import com.keentowers.multiplayer.domain.entity.RoomPlayer;
import com.keentowers.multiplayer.domain.enums.ConnectionStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface RoomPlayerRepository extends JpaRepository<RoomPlayer, Long> {

    List<RoomPlayer> findByRoomIdOrderByPlayerSlotAsc(Long roomId);

    Optional<RoomPlayer> findByRoomIdAndPlayerToken(Long roomId, String playerToken);

    @EntityGraph(attributePaths = "room")
    Optional<RoomPlayer> findByRoomRoomCodeAndPlayerToken(String roomCode, String playerToken);

    @EntityGraph(attributePaths = "room")
    Optional<RoomPlayer> findBySessionId(String sessionId);

    @EntityGraph(attributePaths = "room")
    Optional<RoomPlayer> findWithRoomById(Long id);

    @Query("SELECT rp FROM RoomPlayer rp WHERE rp.connectionStatus = :status AND rp.disconnectedAt <= :cutoff")
    List<RoomPlayer> findTimedOutDisconnectedPlayers(ConnectionStatus status, Instant cutoff);
}
