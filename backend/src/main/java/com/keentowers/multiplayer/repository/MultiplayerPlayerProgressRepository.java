package com.keentowers.multiplayer.repository;

import com.keentowers.multiplayer.domain.entity.MultiplayerPlayerProgress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MultiplayerPlayerProgressRepository extends JpaRepository<MultiplayerPlayerProgress, Long> {

    List<MultiplayerPlayerProgress> findByMatchId(Long matchId);

    Optional<MultiplayerPlayerProgress> findByMatchIdAndRoomPlayerId(Long matchId, Long roomPlayerId);
}
