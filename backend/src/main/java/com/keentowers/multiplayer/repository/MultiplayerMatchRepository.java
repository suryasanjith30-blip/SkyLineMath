package com.keentowers.multiplayer.repository;

import com.keentowers.multiplayer.domain.entity.MultiplayerMatch;
import com.keentowers.multiplayer.domain.enums.MatchStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MultiplayerMatchRepository extends JpaRepository<MultiplayerMatch, Long> {

    @EntityGraph(attributePaths = "room")
    Optional<MultiplayerMatch> findWithRoomById(Long id);

    Optional<MultiplayerMatch> findByRoomId(Long roomId);

    Optional<MultiplayerMatch> findByRoomRoomCode(String roomCode);

    @EntityGraph(attributePaths = "room")
    List<MultiplayerMatch> findByMatchStatus(MatchStatus matchStatus);

    @Query("SELECT m FROM MultiplayerMatch m WHERE m.matchStatus = :status AND m.timerEnabled = true AND m.expiresAt <= :now")
    List<MultiplayerMatch> findExpiredTimedMatches(MatchStatus status, Instant now);
}
