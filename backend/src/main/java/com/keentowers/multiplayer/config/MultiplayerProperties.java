package com.keentowers.multiplayer.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.multiplayer")
public class MultiplayerProperties {
    private int waitingRoomTtlMinutes = 30;
    private int disconnectGraceSeconds = 120;
    private long timerTickMs = 1000;
    private int maxTimerMinutes = 180;
    private int minTimerMinutes = 1;

    public int getWaitingRoomTtlMinutes() {
        return waitingRoomTtlMinutes;
    }

    public void setWaitingRoomTtlMinutes(int waitingRoomTtlMinutes) {
        this.waitingRoomTtlMinutes = waitingRoomTtlMinutes;
    }

    public int getDisconnectGraceSeconds() {
        return disconnectGraceSeconds;
    }

    public void setDisconnectGraceSeconds(int disconnectGraceSeconds) {
        this.disconnectGraceSeconds = disconnectGraceSeconds;
    }

    public long getTimerTickMs() {
        return timerTickMs;
    }

    public void setTimerTickMs(long timerTickMs) {
        this.timerTickMs = timerTickMs;
    }

    public int getMaxTimerMinutes() {
        return maxTimerMinutes;
    }

    public void setMaxTimerMinutes(int maxTimerMinutes) {
        this.maxTimerMinutes = maxTimerMinutes;
    }

    public int getMinTimerMinutes() {
        return minTimerMinutes;
    }

    public void setMinTimerMinutes(int minTimerMinutes) {
        this.minTimerMinutes = minTimerMinutes;
    }
}
