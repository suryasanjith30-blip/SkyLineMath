package com.keentowers.multiplayer.domain.entity;

import com.keentowers.multiplayer.domain.enums.ConnectionStatus;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "room_players")
public class RoomPlayer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id", nullable = false)
    private MultiplayerRoom room;

    @Column(name = "player_slot", nullable = false)
    private int playerSlot;

    @Column(name = "player_name", nullable = false, length = 64)
    private String playerName;

    @Column(name = "player_token", nullable = false, unique = true, length = 128)
    private String playerToken;

    @Column(name = "is_host", nullable = false)
    private boolean host;

    @Column(name = "is_ready", nullable = false)
    private boolean ready;

    @Enumerated(EnumType.STRING)
    @Column(name = "connection_status", nullable = false, length = 24)
    private ConnectionStatus connectionStatus;

    @Column(name = "rematch_requested", nullable = false)
    private boolean rematchRequested;

    @Column(name = "session_id", length = 128)
    private String sessionId;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "disconnected_at")
    private Instant disconnectedAt;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        if (joinedAt == null) joinedAt = now;
        if (lastSeenAt == null) lastSeenAt = now;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public MultiplayerRoom getRoom() { return room; }
    public void setRoom(MultiplayerRoom room) { this.room = room; }

    public int getPlayerSlot() { return playerSlot; }
    public void setPlayerSlot(int playerSlot) { this.playerSlot = playerSlot; }

    public String getPlayerName() { return playerName; }
    public void setPlayerName(String playerName) { this.playerName = playerName; }

    public String getPlayerToken() { return playerToken; }
    public void setPlayerToken(String playerToken) { this.playerToken = playerToken; }

    public boolean isHost() { return host; }
    public void setHost(boolean host) { this.host = host; }

    public boolean isReady() { return ready; }
    public void setReady(boolean ready) { this.ready = ready; }

    public ConnectionStatus getConnectionStatus() { return connectionStatus; }
    public void setConnectionStatus(ConnectionStatus connectionStatus) { this.connectionStatus = connectionStatus; }

    public boolean isRematchRequested() { return rematchRequested; }
    public void setRematchRequested(boolean rematchRequested) { this.rematchRequested = rematchRequested; }

    public String getSessionId() { return sessionId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }

    public Instant getLastSeenAt() { return lastSeenAt; }
    public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }

    public Instant getDisconnectedAt() { return disconnectedAt; }
    public void setDisconnectedAt(Instant disconnectedAt) { this.disconnectedAt = disconnectedAt; }

    public Instant getJoinedAt() { return joinedAt; }
    public void setJoinedAt(Instant joinedAt) { this.joinedAt = joinedAt; }
}
