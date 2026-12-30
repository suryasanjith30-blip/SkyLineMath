package com.keentowers.multiplayer.service;

import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

@Component
public class RoomLockManager {

    private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();

    public ReentrantLock lockFor(String roomCode) {
        return locks.computeIfAbsent(roomCode.trim().toUpperCase(Locale.ROOT), k -> new ReentrantLock());
    }

    public void removeLock(String roomCode) {
        if (roomCode != null) {
            locks.remove(roomCode.trim().toUpperCase(Locale.ROOT));
        }
    }
}
