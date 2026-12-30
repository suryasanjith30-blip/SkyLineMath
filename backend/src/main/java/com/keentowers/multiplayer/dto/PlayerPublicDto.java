package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.domain.enums.ConnectionStatus;

public record PlayerPublicDto(
        int slot,
        String name,
        boolean host,
        boolean ready,
        ConnectionStatus connectionStatus,
        boolean rematchRequested
) {
}
