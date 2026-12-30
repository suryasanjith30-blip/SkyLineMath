package com.keentowers.multiplayer.repository;

import com.keentowers.multiplayer.domain.entity.MultiplayerRoom;
import com.keentowers.multiplayer.domain.enums.RoomStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MultiplayerRoomRepository extends JpaRepository<MultiplayerRoom, Long> {

    Optional<MultiplayerRoom> findByRoomCode(String roomCode);

    Optional<MultiplayerRoom> findByRematchParentRoomId(Long rematchParentRoomId);

    boolean existsByRoomCode(String roomCode);

    @Query("SELECT r FROM MultiplayerRoom r WHERE r.status = :status AND r.expiresAt <= :now")
    List<MultiplayerRoom> findExpiredRooms(RoomStatus status, Instant now);
}
