package com.keentowers.multiplayer.domain.entity;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import com.keentowers.multiplayer.domain.enums.MatchStatus;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "multiplayer_matches")
public class MultiplayerMatch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id", nullable = false, unique = true)
    private MultiplayerRoom room;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_status", nullable = false, length = 24)
    private MatchStatus matchStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "game_type", nullable = false, length = 24)
    private GameType gameType;

    @Column(name = "grid_size", nullable = false)
    private int gridSize;

    @Enumerated(EnumType.STRING)
    @Column(name = "difficulty", nullable = false, length = 24)
    private Difficulty difficulty;

    @Column(name = "puzzle_seed", nullable = false)
    private long puzzleSeed;

    @Column(name = "puzzle_config_json", nullable = false, columnDefinition = "LONGTEXT")
    private String puzzleConfigJson;

    @Column(name = "solution_json", nullable = false, columnDefinition = "LONGTEXT")
    private String solutionJson;

    @Column(name = "timer_enabled", nullable = false)
    private boolean timerEnabled;

    @Column(name = "timer_duration_seconds")
    private Integer timerDurationSeconds;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MultiplayerRoom getRoom() { return room; }
    public void setRoom(MultiplayerRoom room) { this.room = room; }

    public MatchStatus getMatchStatus() { return matchStatus; }
    public void setMatchStatus(MatchStatus matchStatus) { this.matchStatus = matchStatus; }

    public GameType getGameType() { return gameType; }
    public void setGameType(GameType gameType) { this.gameType = gameType; }

    public int getGridSize() { return gridSize; }
    public void setGridSize(int gridSize) { this.gridSize = gridSize; }

    public Difficulty getDifficulty() { return difficulty; }
    public void setDifficulty(Difficulty difficulty) { this.difficulty = difficulty; }

    public long getPuzzleSeed() { return puzzleSeed; }
    public void setPuzzleSeed(long puzzleSeed) { this.puzzleSeed = puzzleSeed; }

    public String getPuzzleConfigJson() { return puzzleConfigJson; }
    public void setPuzzleConfigJson(String puzzleConfigJson) { this.puzzleConfigJson = puzzleConfigJson; }

    public String getSolutionJson() { return solutionJson; }
    public void setSolutionJson(String solutionJson) { this.solutionJson = solutionJson; }

    public boolean isTimerEnabled() { return timerEnabled; }
    public void setTimerEnabled(boolean timerEnabled) { this.timerEnabled = timerEnabled; }

    public Integer getTimerDurationSeconds() { return timerDurationSeconds; }
    public void setTimerDurationSeconds(Integer timerDurationSeconds) { this.timerDurationSeconds = timerDurationSeconds; }

    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }

    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public Instant getEndedAt() { return endedAt; }
    public void setEndedAt(Instant endedAt) { this.endedAt = endedAt; }

    public long getVersion() { return version; }
    public void setVersion(long version) { this.version = version; }
}
