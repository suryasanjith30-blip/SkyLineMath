package com.keentowers.multiplayer.domain.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "multiplayer_player_progress")
public class MultiplayerPlayerProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private MultiplayerMatch match;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_player_id", nullable = false)
    private RoomPlayer roomPlayer;

    @Column(name = "board_state_json", nullable = false, columnDefinition = "TEXT")
    private String boardStateJson;

    @Column(name = "filled_cells", nullable = false)
    private int filledCells;

    @Column(name = "correct_cells", nullable = false)
    private int correctCells;

    @Column(name = "total_cells", nullable = false)
    private int totalCells;

    @Column(name = "completion_percentage", nullable = false, precision = 5, scale = 2)
    private BigDecimal completionPercentage = BigDecimal.ZERO;

    @Column(name = "error_count", nullable = false)
    private int errorCount;

    @Column(name = "hints_used", nullable = false)
    private int hintsUsed;

    @Column(name = "is_completed", nullable = false)
    private boolean completed;

    @Column(name = "completion_time_ms")
    private Long completionTimeMs;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onTouch() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MultiplayerMatch getMatch() { return match; }
    public void setMatch(MultiplayerMatch match) { this.match = match; }

    public RoomPlayer getRoomPlayer() { return roomPlayer; }
    public void setRoomPlayer(RoomPlayer roomPlayer) { this.roomPlayer = roomPlayer; }

    public String getBoardStateJson() { return boardStateJson; }
    public void setBoardStateJson(String boardStateJson) { this.boardStateJson = boardStateJson; }

    public int getFilledCells() { return filledCells; }
    public void setFilledCells(int filledCells) { this.filledCells = filledCells; }

    public int getCorrectCells() { return correctCells; }
    public void setCorrectCells(int correctCells) { this.correctCells = correctCells; }

    public int getTotalCells() { return totalCells; }
    public void setTotalCells(int totalCells) { this.totalCells = totalCells; }

    public BigDecimal getCompletionPercentage() { return completionPercentage; }
    public void setCompletionPercentage(BigDecimal completionPercentage) { this.completionPercentage = completionPercentage; }

    public int getErrorCount() { return errorCount; }
    public void setErrorCount(int errorCount) { this.errorCount = errorCount; }

    public int getHintsUsed() { return hintsUsed; }
    public void setHintsUsed(int hintsUsed) { this.hintsUsed = hintsUsed; }

    public boolean isCompleted() { return completed; }
    public void setCompleted(boolean completed) { this.completed = completed; }

    public Long getCompletionTimeMs() { return completionTimeMs; }
    public void setCompletionTimeMs(Long completionTimeMs) { this.completionTimeMs = completionTimeMs; }

    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
