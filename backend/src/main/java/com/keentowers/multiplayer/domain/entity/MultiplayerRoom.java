package com.keentowers.multiplayer.domain.entity;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import com.keentowers.multiplayer.domain.enums.RoomStatus;
import jakarta.persistence.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "multiplayer_rooms")
public class MultiplayerRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "room_code", nullable = false, unique = true, length = 16)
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
    @Column(name = "status", nullable = false, length = 24)
    private RoomStatus status;

    @Column(name = "host_player_id")
    private Long hostPlayerId;

    @Column(name = "max_players", nullable = false)
    private int maxPlayers = 2;

    @Column(name = "rematch_parent_room_id")
    private Long rematchParentRoomId;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "room", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    @OrderBy("playerSlot ASC")
    private List<RoomPlayer> players = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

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

    public RoomStatus getStatus() { return status; }
    public void setStatus(RoomStatus status) { this.status = status; }

    public Long getHostPlayerId() { return hostPlayerId; }
    public void setHostPlayerId(Long hostPlayerId) { this.hostPlayerId = hostPlayerId; }

    public int getMaxPlayers() { return maxPlayers; }
    public void setMaxPlayers(int maxPlayers) { this.maxPlayers = maxPlayers; }

    public Long getRematchParentRoomId() { return rematchParentRoomId; }
    public void setRematchParentRoomId(Long rematchParentRoomId) { this.rematchParentRoomId = rematchParentRoomId; }

    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public List<RoomPlayer> getPlayers() { return players; }
    public void setPlayers(List<RoomPlayer> players) { this.players = players; }
}
