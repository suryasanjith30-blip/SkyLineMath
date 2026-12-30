package com.keentowers.multiplayer.domain.entity;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import com.keentowers.multiplayer.domain.enums.MatchOutcome;
import com.keentowers.multiplayer.domain.enums.WinReason;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "multiplayer_match_results")
public class MultiplayerMatchResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false, unique = true)
    private MultiplayerMatch match;

    @Column(name = "room_code", nullable = false, length = 16)
    private String roomCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "game_type", nullable = false, length = 24)
    private GameType gameType;

    @Column(name = "grid_size", nullable = false)
    private int gridSize;

    @Enumerated(EnumType.STRING)
    @Column(name = "difficulty", nullable = false, length = 24)
    private Difficulty difficulty;

    @Column(name = "timer_enabled", nullable = false)
    private boolean timerEnabled;

    @Column(name = "timer_duration_seconds")
    private Integer timerDurationSeconds;

    @Enumerated(EnumType.STRING)
    @Column(name = "outcome", nullable = false, length = 24)
    private MatchOutcome outcome;

    @Enumerated(EnumType.STRING)
    @Column(name = "win_reason", nullable = false, length = 48)
    private WinReason winReason;

    @Column(name = "winner_room_player_id")
    private Long winnerRoomPlayerId;

    @Column(name = "winner_name", length = 64)
    private String winnerName;

    @Column(name = "player1_name", nullable = false, length = 64)
    private String player1Name;

    @Column(name = "player1_correct_cells", nullable = false)
    private int player1CorrectCells;

    @Column(name = "player1_completion_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal player1CompletionPct;

    @Column(name = "player1_completion_time_ms")
    private Long player1CompletionTimeMs;

    @Column(name = "player2_name", nullable = false, length = 64)
    private String player2Name;

    @Column(name = "player2_correct_cells", nullable = false)
    private int player2CorrectCells;

    @Column(name = "player2_completion_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal player2CompletionPct;

    @Column(name = "player2_completion_time_ms")
    private Long player2CompletionTimeMs;

    @Column(name = "total_cells", nullable = false)
    private int totalCells;

    @Column(name = "match_duration_ms", nullable = false)
    private long matchDurationMs;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MultiplayerMatch getMatch() { return match; }
    public void setMatch(MultiplayerMatch match) { this.match = match; }

    public String getRoomCode() { return roomCode; }
    public void setRoomCode(String roomCode) { this.roomCode = roomCode; }

    public GameType getGameType() { return gameType; }
    public void setGameType(GameType gameType) { this.gameType = gameType; }

    public int getGridSize() { return gridSize; }
    public void setGridSize(int gridSize) { this.gridSize = gridSize; }

    public Difficulty getDifficulty() { return difficulty; }
    public void setDifficulty(Difficulty difficulty) { this.difficulty = difficulty; }

    public boolean isTimerEnabled() { return timerEnabled; }
    public void setTimerEnabled(boolean timerEnabled) { this.timerEnabled = timerEnabled; }

    public Integer getTimerDurationSeconds() { return timerDurationSeconds; }
    public void setTimerDurationSeconds(Integer timerDurationSeconds) { this.timerDurationSeconds = timerDurationSeconds; }

    public MatchOutcome getOutcome() { return outcome; }
    public void setOutcome(MatchOutcome outcome) { this.outcome = outcome; }

    public WinReason getWinReason() { return winReason; }
    public void setWinReason(WinReason winReason) { this.winReason = winReason; }

    public Long getWinnerRoomPlayerId() { return winnerRoomPlayerId; }
    public void setWinnerRoomPlayerId(Long winnerRoomPlayerId) { this.winnerRoomPlayerId = winnerRoomPlayerId; }

    public String getWinnerName() { return winnerName; }
    public void setWinnerName(String winnerName) { this.winnerName = winnerName; }

    public String getPlayer1Name() { return player1Name; }
    public void setPlayer1Name(String player1Name) { this.player1Name = player1Name; }

    public int getPlayer1CorrectCells() { return player1CorrectCells; }
    public void setPlayer1CorrectCells(int player1CorrectCells) { this.player1CorrectCells = player1CorrectCells; }

    public BigDecimal getPlayer1CompletionPct() { return player1CompletionPct; }
    public void setPlayer1CompletionPct(BigDecimal player1CompletionPct) { this.player1CompletionPct = player1CompletionPct; }

    public Long getPlayer1CompletionTimeMs() { return player1CompletionTimeMs; }
    public void setPlayer1CompletionTimeMs(Long player1CompletionTimeMs) { this.player1CompletionTimeMs = player1CompletionTimeMs; }

    public String getPlayer2Name() { return player2Name; }
    public void setPlayer2Name(String player2Name) { this.player2Name = player2Name; }

    public int getPlayer2CorrectCells() { return player2CorrectCells; }
    public void setPlayer2CorrectCells(int player2CorrectCells) { this.player2CorrectCells = player2CorrectCells; }

    public BigDecimal getPlayer2CompletionPct() { return player2CompletionPct; }
    public void setPlayer2CompletionPct(BigDecimal player2CompletionPct) { this.player2CompletionPct = player2CompletionPct; }

    public Long getPlayer2CompletionTimeMs() { return player2CompletionTimeMs; }
    public void setPlayer2CompletionTimeMs(Long player2CompletionTimeMs) { this.player2CompletionTimeMs = player2CompletionTimeMs; }

    public int getTotalCells() { return totalCells; }
    public void setTotalCells(int totalCells) { this.totalCells = totalCells; }

    public long getMatchDurationMs() { return matchDurationMs; }
    public void setMatchDurationMs(long matchDurationMs) { this.matchDurationMs = matchDurationMs; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
