package com.keentowers.multiplayer.repository;

import com.keentowers.multiplayer.domain.entity.MultiplayerMatchResult;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MultiplayerMatchResultRepository extends JpaRepository<MultiplayerMatchResult, Long> {

    Optional<MultiplayerMatchResult> findByMatchId(Long matchId);

    List<MultiplayerMatchResult> findAllByOrderByCreatedAtDesc(Pageable pageable);

    List<MultiplayerMatchResult> findByRoomCodeOrderByCreatedAtDesc(String roomCode);
}
