-- Keen + Towers Multiplayer MySQL 8.0 Schema
-- Creates the 5 core multiplayer tables with foreign keys and indexes.

CREATE DATABASE IF NOT EXISTS keen_towers
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE keen_towers;

CREATE TABLE IF NOT EXISTS multiplayer_rooms (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    room_code VARCHAR(16) NOT NULL,
    game_type VARCHAR(24) NOT NULL COMMENT 'KEEN, TOWERS, COMBINED',
    grid_size INT NOT NULL COMMENT '4, 5, 6, or 7',
    difficulty VARCHAR(24) NOT NULL COMMENT 'EASY, MEDIUM, HARD',
    timer_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    timer_duration_seconds INT NULL,
    status VARCHAR(24) NOT NULL COMMENT 'WAITING, IN_PROGRESS, COMPLETED, EXPIRED, CANCELLED',
    host_player_id BIGINT NULL,
    max_players INT NOT NULL DEFAULT 2,
    rematch_parent_room_id BIGINT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT uk_multiplayer_rooms_code UNIQUE (room_code),
    CONSTRAINT fk_rooms_rematch_parent FOREIGN KEY (rematch_parent_room_id) REFERENCES multiplayer_rooms(id) ON DELETE SET NULL,
    INDEX idx_rooms_status_expires (status, expires_at),
    INDEX idx_rooms_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS room_players (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    room_id BIGINT NOT NULL,
    player_slot INT NOT NULL COMMENT '1 or 2',
    player_name VARCHAR(64) NOT NULL,
    player_token VARCHAR(128) NOT NULL,
    is_host BOOLEAN NOT NULL DEFAULT FALSE,
    is_ready BOOLEAN NOT NULL DEFAULT FALSE,
    connection_status VARCHAR(24) NOT NULL COMMENT 'ONLINE, DISCONNECTED, LEFT',
    rematch_requested BOOLEAN NOT NULL DEFAULT FALSE,
    session_id VARCHAR(128) NULL,
    last_seen_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    disconnected_at TIMESTAMP(3) NULL,
    joined_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_room_players_room FOREIGN KEY (room_id) REFERENCES multiplayer_rooms(id) ON DELETE CASCADE,
    CONSTRAINT uk_room_player_slot UNIQUE (room_id, player_slot),
    CONSTRAINT uk_room_player_token UNIQUE (player_token),
    INDEX idx_room_players_room (room_id),
    INDEX idx_room_players_session (session_id),
    INDEX idx_room_players_conn (connection_status, disconnected_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS multiplayer_matches (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    room_id BIGINT NOT NULL,
    match_status VARCHAR(24) NOT NULL COMMENT 'IN_PROGRESS, COMPLETED, EXPIRED, CANCELLED',
    game_type VARCHAR(24) NOT NULL,
    grid_size INT NOT NULL,
    difficulty VARCHAR(24) NOT NULL,
    puzzle_seed BIGINT NOT NULL,
    puzzle_config_json LONGTEXT NOT NULL COMMENT 'Immutable public puzzle configuration shared identically with both players',
    solution_json LONGTEXT NOT NULL COMMENT 'Server-only immutable solution matrix; never exposed before match end',
    timer_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    timer_duration_seconds INT NULL,
    started_at TIMESTAMP(3) NOT NULL,
    expires_at TIMESTAMP(3) NULL,
    ended_at TIMESTAMP(3) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_matches_room FOREIGN KEY (room_id) REFERENCES multiplayer_rooms(id) ON DELETE CASCADE,
    CONSTRAINT uk_matches_room UNIQUE (room_id),
    INDEX idx_matches_status_expires (match_status, expires_at),
    INDEX idx_matches_started_at (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS multiplayer_player_progress (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    match_id BIGINT NOT NULL,
    room_player_id BIGINT NOT NULL,
    board_state_json TEXT NOT NULL COMMENT 'Current board snapshot only; individual moves are not permanently logged',
    filled_cells INT NOT NULL DEFAULT 0,
    correct_cells INT NOT NULL DEFAULT 0,
    total_cells INT NOT NULL,
    completion_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    error_count INT NOT NULL DEFAULT 0,
    hints_used INT NOT NULL DEFAULT 0,
    is_completed BOOLEAN NOT NULL DEFAULT FALSE,
    completion_time_ms BIGINT NULL,
    completed_at TIMESTAMP(3) NULL,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_progress_match FOREIGN KEY (match_id) REFERENCES multiplayer_matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_progress_player FOREIGN KEY (room_player_id) REFERENCES room_players(id) ON DELETE CASCADE,
    CONSTRAINT uk_progress_match_player UNIQUE (match_id, room_player_id),
    INDEX idx_progress_match (match_id),
    INDEX idx_progress_player (room_player_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS multiplayer_match_results (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    match_id BIGINT NOT NULL,
    room_code VARCHAR(16) NOT NULL,
    game_type VARCHAR(24) NOT NULL,
    grid_size INT NOT NULL,
    difficulty VARCHAR(24) NOT NULL,
    timer_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    timer_duration_seconds INT NULL,
    outcome VARCHAR(24) NOT NULL COMMENT 'PLAYER_1_WIN, PLAYER_2_WIN, DRAW, CANCELLED',
    win_reason VARCHAR(48) NOT NULL COMMENT 'FIRST_COMPLETION, TIME_EXPIRED_MORE_CELLS, TIME_EXPIRED_TIE, OPPONENT_LEFT, DISCONNECT_TIMEOUT, CANCELLED',
    winner_room_player_id BIGINT NULL,
    winner_name VARCHAR(64) NULL,
    player1_name VARCHAR(64) NOT NULL,
    player1_correct_cells INT NOT NULL DEFAULT 0,
    player1_completion_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    player1_completion_time_ms BIGINT NULL,
    player2_name VARCHAR(64) NOT NULL,
    player2_correct_cells INT NOT NULL DEFAULT 0,
    player2_completion_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    player2_completion_time_ms BIGINT NULL,
    total_cells INT NOT NULL,
    match_duration_ms BIGINT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_results_match FOREIGN KEY (match_id) REFERENCES multiplayer_matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_results_winner FOREIGN KEY (winner_room_player_id) REFERENCES room_players(id) ON DELETE SET NULL,
    CONSTRAINT uk_results_match UNIQUE (match_id),
    INDEX idx_results_created_at (created_at DESC),
    INDEX idx_results_room_code (room_code),
    INDEX idx_results_winner (winner_room_player_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
