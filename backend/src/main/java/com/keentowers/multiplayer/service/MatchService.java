package com.keentowers.multiplayer.service;

import com.keentowers.multiplayer.config.MultiplayerProperties;
import com.keentowers.multiplayer.domain.entity.*;
import com.keentowers.multiplayer.domain.enums.*;
import com.keentowers.multiplayer.dto.*;
import com.keentowers.multiplayer.exception.RoomNotFoundException;
import com.keentowers.multiplayer.exception.RoomStateException;
import com.keentowers.multiplayer.exception.UnauthorizedRoomAccessException;
import com.keentowers.multiplayer.puzzle.*;
import com.keentowers.multiplayer.repository.*;
import com.keentowers.multiplayer.security.RoomAuthService;
import com.keentowers.multiplayer.security.RoomPrincipal;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Function;

@Service
public class MatchService {

    private static final String ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final MultiplayerRoomRepository roomRepository;
    private final RoomPlayerRepository playerRepository;
    private final MultiplayerMatchRepository matchRepository;
    private final MultiplayerPlayerProgressRepository progressRepository;
    private final MultiplayerMatchResultRepository resultRepository;
    private final PuzzleGeneratorService puzzleGeneratorService;
    private final PuzzleValidatorService puzzleValidatorService;
    private final RoomAuthService roomAuthService;
    private final RoomLockManager lockManager;
    private final MultiplayerMapper mapper;
    private final MultiplayerProperties properties;
    private final SimpMessagingTemplate messagingTemplate;
    private final TransactionTemplate txTemplate;

    public MatchService(
            MultiplayerRoomRepository roomRepository,
            RoomPlayerRepository playerRepository,
            MultiplayerMatchRepository matchRepository,
            MultiplayerPlayerProgressRepository progressRepository,
            MultiplayerMatchResultRepository resultRepository,
            PuzzleGeneratorService puzzleGeneratorService,
            PuzzleValidatorService puzzleValidatorService,
            RoomAuthService roomAuthService,
            RoomLockManager lockManager,
            MultiplayerMapper mapper,
            MultiplayerProperties properties,
            SimpMessagingTemplate messagingTemplate,
            PlatformTransactionManager transactionManager
    ) {
        this.roomRepository = roomRepository;
        this.playerRepository = playerRepository;
        this.matchRepository = matchRepository;
        this.progressRepository = progressRepository;
        this.resultRepository = resultRepository;
        this.puzzleGeneratorService = puzzleGeneratorService;
        this.puzzleValidatorService = puzzleValidatorService;
        this.roomAuthService = roomAuthService;
        this.lockManager = lockManager;
        this.mapper = mapper;
        this.properties = properties;
        this.messagingTemplate = messagingTemplate;
        this.txTemplate = new TransactionTemplate(transactionManager);
    }

    private <T> T executeLockedTx(String roomCode, Function<List<Runnable>, T> action) {
        ReentrantLock lock = lockManager.lockFor(roomCode);
        lock.lock();
        try {
            List<Runnable> postCommitActions = new ArrayList<>();
            T result = txTemplate.execute(status -> action.apply(postCommitActions));
            for (Runnable r : postCommitActions) {
                r.run();
            }
            return result;
        } finally {
            lock.unlock();
        }
    }

    @Transactional
    public RoomJoinedResponse createRoom(CreateRoomRequest req) {
        Integer durationSeconds = validateTimerConfig(req.timerEnabled(), req.timerDurationMinutes());
        String roomCode = generateUniqueRoomCode();
        Instant now = Instant.now();

        MultiplayerRoom room = new MultiplayerRoom();
        room.setRoomCode(roomCode);
        room.setGameType(req.gameType());
        room.setGridSize(req.gridSize());
        room.setDifficulty(req.difficulty());
        room.setTimerEnabled(req.timerEnabled());
        room.setTimerDurationSeconds(durationSeconds);
        room.setStatus(RoomStatus.WAITING);
        room.setMaxPlayers(2);
        room.setExpiresAt(now.plus(Duration.ofMinutes(properties.getWaitingRoomTtlMinutes())));
        room = roomRepository.save(room);

        RoomPlayer host = new RoomPlayer();
        host.setRoom(room);
        host.setPlayerSlot(1);
        host.setPlayerName(req.playerName().trim());
        host.setPlayerToken(roomAuthService.generatePlayerToken());
        host.setHost(true);
        host.setReady(false);
        host.setConnectionStatus(ConnectionStatus.ONLINE);
        host.setLastSeenAt(now);
        host = playerRepository.save(host);

        room.setHostPlayerId(host.getId());
        roomRepository.save(room);

        RoomSnapshotDto snapshot = mapper.toRoomSnapshot(room, List.of(host), null);
        return new RoomJoinedResponse(roomCode, host.getPlayerSlot(), host.getPlayerToken(), host.getPlayerName(), snapshot);
    }

    public RoomJoinedResponse joinRoom(String rawRoomCode, JoinRoomRequest req) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            MultiplayerRoom room = findRoomOrThrow(roomCode);
            Instant now = Instant.now();

            if (room.getStatus() == RoomStatus.WAITING && now.isAfter(room.getExpiresAt())) {
                room.setStatus(RoomStatus.EXPIRED);
                roomRepository.save(room);
                throw new RoomStateException("This room has expired.");
            }
            if (room.getStatus() != RoomStatus.WAITING) {
                throw new RoomStateException("Cannot join room: current status is " + room.getStatus());
            }

            List<RoomPlayer> existingPlayers = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
            List<RoomPlayer> activePlayers = existingPlayers.stream()
                    .filter(p -> p.getConnectionStatus() != ConnectionStatus.LEFT)
                    .toList();

            if (activePlayers.size() >= room.getMaxPlayers()) {
                throw new RoomStateException("Room is already full.");
            }

            int nextSlot = activePlayers.stream().noneMatch(p -> p.getPlayerSlot() == 2) ? 2 : 1;
            existingPlayers.stream()
                    .filter(p -> p.getPlayerSlot() == nextSlot && p.getConnectionStatus() == ConnectionStatus.LEFT)
                    .forEach(playerRepository::delete);
            playerRepository.flush();

            RoomPlayer guest = new RoomPlayer();
            guest.setRoom(room);
            guest.setPlayerSlot(nextSlot);
            guest.setPlayerName(req.playerName().trim());
            guest.setPlayerToken(roomAuthService.generatePlayerToken());
            guest.setHost(false);
            guest.setReady(false);
            guest.setConnectionStatus(ConnectionStatus.ONLINE);
            guest.setLastSeenAt(now);
            guest = playerRepository.save(guest);

            List<RoomPlayer> updatedPlayers = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
            RoomSnapshotDto snapshot = mapper.toRoomSnapshot(room, updatedPlayers, null);
            postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_JOINED", snapshot));

            return new RoomJoinedResponse(roomCode, guest.getPlayerSlot(), guest.getPlayerToken(), guest.getPlayerName(), snapshot);
        });
    }

    @Transactional(readOnly = true)
    public RoomSnapshotDto getRoomSnapshot(String rawRoomCode) {
        String roomCode = normalizeCode(rawRoomCode);
        MultiplayerRoom room = findRoomOrThrow(roomCode);
        List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
        String rematchCode = roomRepository.findByRematchParentRoomId(room.getId())
                .map(MultiplayerRoom::getRoomCode)
                .orElse(null);
        return mapper.toRoomSnapshot(room, players, rematchCode);
    }

    public PrivateBoardSyncPayload reconnectAndSync(String rawRoomCode, String playerToken) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = player.getRoom();
            Instant now = Instant.now();

            boolean wasDisconnected = player.getConnectionStatus() == ConnectionStatus.DISCONNECTED;
            player.setConnectionStatus(ConnectionStatus.ONLINE);
            player.setDisconnectedAt(null);
            player.setLastSeenAt(now);
            playerRepository.save(player);

            List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
            String rematchCode = roomRepository.findByRematchParentRoomId(room.getId())
                    .map(MultiplayerRoom::getRoomCode)
                    .orElse(null);
            RoomSnapshotDto roomSnapshot = mapper.toRoomSnapshot(room, players, rematchCode);

            if (wasDisconnected) {
                Map<String, Object> payload = Map.of(
                        "slot", player.getPlayerSlot(),
                        "name", player.getPlayerName(),
                        "room", roomSnapshot
                );
                postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_RECONNECTED", payload));
            }

            Optional<MultiplayerMatch> matchOpt = matchRepository.findByRoomId(room.getId());
            if (matchOpt.isEmpty()) {
                return new PrivateBoardSyncPayload(
                        null, roomCode, player.getPlayerSlot(), roomSnapshot,
                        null, null, List.of(), null, null, null, null
                );
            }

            MultiplayerMatch match = matchOpt.get();
            PuzzlePublicConfig publicConfig = mapper.parsePublicConfig(match);
            int[][] solution = mapper.parseSolution(match);

            List<MultiplayerPlayerProgress> progressList = progressRepository.findByMatchId(match.getId());
            MultiplayerPlayerProgress ownProgress = progressList.stream()
                    .filter(p -> p.getRoomPlayer().getId().equals(player.getId()))
                    .findFirst()
                    .orElseThrow(() -> new RoomStateException("Player progress not found."));

            MultiplayerPlayerProgress oppProgress = progressList.stream()
                    .filter(p -> !p.getRoomPlayer().getId().equals(player.getId()))
                    .findFirst()
                    .orElse(null);

            int[][] ownBoard = mapper.parseBoardState(ownProgress);
            BoardValidationResult validation = puzzleValidatorService.validate(publicConfig, solution, ownBoard);

            MatchResultDto resultDto = null;
            if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
                resultDto = resultRepository.findByMatchId(match.getId())
                        .map(r -> mapper.toResultDto(r, solution))
                        .orElse(null);
            }

            return new PrivateBoardSyncPayload(
                    match.getId(),
                    roomCode,
                    player.getPlayerSlot(),
                    roomSnapshot,
                    publicConfig,
                    ownBoard,
                    validation.errorCells(),
                    mapper.toProgressDto(ownProgress),
                    oppProgress != null ? mapper.toProgressDto(oppProgress) : null,
                    mapper.toTimerSync(match, now),
                    resultDto
            );
        });
    }

    public RoomSnapshotDto setReady(String rawRoomCode, String playerToken, boolean ready) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = player.getRoom();
            Instant now = Instant.now();

            if (room.getStatus() == RoomStatus.WAITING && now.isAfter(room.getExpiresAt())) {
                room.setStatus(RoomStatus.EXPIRED);
                roomRepository.save(room);
                RoomSnapshotDto expiredSnap = mapper.toRoomSnapshot(
                        room, playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId()), null);
                postCommit.add(() -> broadcastEvent(roomCode, "ROOM_EXPIRED", expiredSnap));
                throw new RoomStateException("Room has expired.");
            }
            if (room.getStatus() != RoomStatus.WAITING) {
                throw new RoomStateException("Cannot change ready status when room is " + room.getStatus());
            }

            player.setReady(ready);
            player.setConnectionStatus(ConnectionStatus.ONLINE);
            player.setLastSeenAt(now);
            playerRepository.save(player);

            List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
            RoomSnapshotDto snapshot = mapper.toRoomSnapshot(room, players, null);
            postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_READY_CHANGED", snapshot));

            boolean bothPresentAndReady = players.size() == 2
                    && players.stream().allMatch(p -> p.isReady() && p.getConnectionStatus() == ConnectionStatus.ONLINE);

            if (bothPresentAndReady) {
                MatchStartPayload startPayload = startMatchLocked(room, players, now);
                if (startPayload != null) {
                    postCommit.add(() -> broadcastEvent(room.getRoomCode(), "MATCH_STARTED", startPayload));
                }
            }
            return mapper.toRoomSnapshot(room, players, null);
        });
    }

    private MatchStartPayload startMatchLocked(MultiplayerRoom room, List<RoomPlayer> players, Instant now) {
        if (room.getStatus() != RoomStatus.WAITING || matchRepository.findByRoomId(room.getId()).isPresent()) {
            return null;
        }

        GeneratedPuzzle generated = puzzleGeneratorService.generate(
                room.getGameType(),
                room.getGridSize(),
                room.getDifficulty()
        );

        room.setStatus(RoomStatus.IN_PROGRESS);
        roomRepository.save(room);

        MultiplayerMatch match = new MultiplayerMatch();
        match.setRoom(room);
        match.setMatchStatus(MatchStatus.IN_PROGRESS);
        match.setGameType(room.getGameType());
        match.setGridSize(room.getGridSize());
        match.setDifficulty(room.getDifficulty());
        match.setPuzzleSeed(generated.seed());
        match.setPuzzleConfigJson(mapper.toJson(generated.publicConfig()));
        match.setSolutionJson(mapper.toJson(generated.solution()));
        match.setTimerEnabled(room.isTimerEnabled());
        match.setTimerDurationSeconds(room.getTimerDurationSeconds());
        match.setStartedAt(now);
        if (room.isTimerEnabled() && room.getTimerDurationSeconds() != null) {
            match.setExpiresAt(now.plusSeconds(room.getTimerDurationSeconds()));
        }
        match = matchRepository.save(match);

        int totalCells = room.getGridSize() * room.getGridSize();
        List<PlayerProgressPublicDto> progressDtos = new ArrayList<>();
        for (RoomPlayer rp : players) {
            int[][] initialBoard = mapper.deepCopyGrid(generated.publicConfig().initialGrid());
            BoardValidationResult initialVal = puzzleValidatorService.validate(
                    generated.publicConfig(), generated.solution(), initialBoard);

            MultiplayerPlayerProgress prog = new MultiplayerPlayerProgress();
            prog.setMatch(match);
            prog.setRoomPlayer(rp);
            prog.setBoardStateJson(mapper.toJson(initialBoard));
            prog.setFilledCells(initialVal.filledCells());
            prog.setCorrectCells(initialVal.correctCells());
            prog.setTotalCells(totalCells);
            prog.setCompletionPercentage(initialVal.completionPercentage());
            prog.setErrorCount(initialVal.errorCount());
            prog.setHintsUsed(0);
            prog.setCompleted(false);
            prog = progressRepository.save(prog);
            progressDtos.add(mapper.toProgressDto(prog));
        }

        return new MatchStartPayload(
                match.getId(),
                room.getRoomCode(),
                generated.publicConfig(),
                mapper.toTimerSync(match, now),
                progressDtos
        );
    }

    public MoveFeedbackPayload submitMove(String rawRoomCode, String playerToken, MoveRequest req) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = player.getRoom();
            MultiplayerMatch match = matchRepository.findByRoomId(room.getId())
                    .orElseThrow(() -> new RoomStateException("Match has not started yet."));

            Instant now = Instant.now();
            if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
                throw new RoomStateException("Match is already " + match.getMatchStatus());
            }
            if (match.isTimerEnabled() && match.getExpiresAt() != null && !now.isBefore(match.getExpiresAt())) {
                MatchResultDto expiredDto = expireTimedMatchLocked(match, now);
                if (expiredDto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", expiredDto));
                }
                throw new RoomStateException("Match time has expired.");
            }

            int n = match.getGridSize();
            if (req.row() < 0 || req.row() >= n || req.col() < 0 || req.col() >= n) {
                throw new RoomStateException("Cell coordinates out of bounds.");
            }
            if (req.value() < 0 || req.value() > n) {
                throw new RoomStateException("Cell value must be between 0 and " + n);
            }

            PuzzlePublicConfig publicConfig = mapper.parsePublicConfig(match);
            if (publicConfig.initialGrid()[req.row()][req.col()] != 0) {
                throw new RoomStateException("Cannot modify an immutable initial clue cell.");
            }

            MultiplayerPlayerProgress progress = progressRepository
                    .findByMatchIdAndRoomPlayerId(match.getId(), player.getId())
                    .orElseThrow(() -> new RoomStateException("Player progress record not found."));

            if (progress.isCompleted()) {
                throw new RoomStateException("You have already completed the puzzle.");
            }

            player.setLastSeenAt(now);
            player.setConnectionStatus(ConnectionStatus.ONLINE);
            playerRepository.save(player);

            int[][] board = mapper.parseBoardState(progress);
            board[req.row()][req.col()] = req.value();

            int[][] solution = mapper.parseSolution(match);
            BoardValidationResult validation = puzzleValidatorService.validate(publicConfig, solution, board);

            updateProgressEntity(progress, board, validation);
            progress = progressRepository.save(progress);

            if (validation.validCompleted()) {
                MatchResultDto resultDto = finalizeFirstCompletionLocked(room, match, player, progress, solution, now);
                if (resultDto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", resultDto));
                }
            }

            List<PlayerProgressPublicDto> allProgress = collectSortedProgress(match.getId());
            postCommit.add(() -> broadcastEvent(roomCode, "PROGRESS_UPDATED", allProgress));

            MoveFeedbackPayload feedback = new MoveFeedbackPayload(
                    true,
                    req.row(),
                    req.col(),
                    req.value(),
                    board,
                    validation.errorCells(),
                    mapper.toProgressDto(progress),
                    validation.feedbackMessage()
            );
            String token = player.getPlayerToken();
            postCommit.add(() -> sendPrivateBoardMessage(token, "/queue/board", feedback));
            return feedback;
        });
    }

    public MoveFeedbackPayload submitFullBoard(String rawRoomCode, String playerToken, SubmitBoardRequest req) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = player.getRoom();
            MultiplayerMatch match = matchRepository.findByRoomId(room.getId())
                    .orElseThrow(() -> new RoomStateException("Match has not started yet."));

            Instant now = Instant.now();
            if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
                throw new RoomStateException("Match is already " + match.getMatchStatus());
            }
            if (match.isTimerEnabled() && match.getExpiresAt() != null && !now.isBefore(match.getExpiresAt())) {
                MatchResultDto expiredDto = expireTimedMatchLocked(match, now);
                if (expiredDto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", expiredDto));
                }
                throw new RoomStateException("Match time has expired.");
            }

            PuzzlePublicConfig publicConfig = mapper.parsePublicConfig(match);
            int n = match.getGridSize();
            int[][] submitted = req.board();
            if (submitted == null || submitted.length != n) {
                throw new RoomStateException("Invalid board dimensions.");
            }

            int[][] sanitized = new int[n][n];
            for (int r = 0; r < n; r++) {
                if (submitted[r] == null || submitted[r].length != n) {
                    throw new RoomStateException("Invalid board row length at row " + r);
                }
                for (int c = 0; c < n; c++) {
                    int initial = publicConfig.initialGrid()[r][c];
                    int val = submitted[r][c];
                    if (val < 0 || val > n) {
                        throw new RoomStateException("Invalid cell value at (" + r + "," + c + ")");
                    }
                    sanitized[r][c] = initial != 0 ? initial : val;
                }
            }

            MultiplayerPlayerProgress progress = progressRepository
                    .findByMatchIdAndRoomPlayerId(match.getId(), player.getId())
                    .orElseThrow(() -> new RoomStateException("Player progress record not found."));

            int[][] solution = mapper.parseSolution(match);
            BoardValidationResult validation = puzzleValidatorService.validate(publicConfig, solution, sanitized);

            updateProgressEntity(progress, sanitized, validation);
            progress = progressRepository.save(progress);

            if (validation.validCompleted()) {
                MatchResultDto resultDto = finalizeFirstCompletionLocked(room, match, player, progress, solution, now);
                if (resultDto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", resultDto));
                }
            }

            List<PlayerProgressPublicDto> allProgress = collectSortedProgress(match.getId());
            postCommit.add(() -> broadcastEvent(roomCode, "PROGRESS_UPDATED", allProgress));

            MoveFeedbackPayload feedback = new MoveFeedbackPayload(
                    validation.validCompleted(),
                    -1,
                    -1,
                    0,
                    sanitized,
                    validation.errorCells(),
                    mapper.toProgressDto(progress),
                    validation.validCompleted()
                            ? "Puzzle validated and accepted!"
                            : "Submission rejected: " + validation.feedbackMessage()
            );
            String token = player.getPlayerToken();
            postCommit.add(() -> sendPrivateBoardMessage(token, "/queue/board", feedback));
            return feedback;
        });
    }

    public MoveFeedbackPayload requestHint(String rawRoomCode, String playerToken, HintRequest req) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = player.getRoom();
            MultiplayerMatch match = matchRepository.findByRoomId(room.getId())
                    .orElseThrow(() -> new RoomStateException("Match has not started yet."));

            Instant now = Instant.now();
            if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
                throw new RoomStateException("Match is already " + match.getMatchStatus());
            }

            MultiplayerPlayerProgress progress = progressRepository
                    .findByMatchIdAndRoomPlayerId(match.getId(), player.getId())
                    .orElseThrow(() -> new RoomStateException("Player progress record not found."));

            if (progress.isCompleted()) {
                throw new RoomStateException("Puzzle already completed.");
            }

            PuzzlePublicConfig publicConfig = mapper.parsePublicConfig(match);
            int[][] solution = mapper.parseSolution(match);
            int[][] board = mapper.parseBoardState(progress);
            int n = match.getGridSize();

            CellCoord target = chooseHintCell(req, board, solution, publicConfig.initialGrid(), n);
            if (target == null) {
                throw new RoomStateException("No cells available for hint.");
            }

            int revealedVal = solution[target.row()][target.col()];
            board[target.row()][target.col()] = revealedVal;
            progress.setHintsUsed(progress.getHintsUsed() + 1);

            BoardValidationResult validation = puzzleValidatorService.validate(publicConfig, solution, board);
            updateProgressEntity(progress, board, validation);
            progress = progressRepository.save(progress);

            if (validation.validCompleted()) {
                MatchResultDto resultDto = finalizeFirstCompletionLocked(room, match, player, progress, solution, now);
                if (resultDto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", resultDto));
                }
            }

            List<PlayerProgressPublicDto> allProgress = collectSortedProgress(match.getId());
            postCommit.add(() -> broadcastEvent(roomCode, "PROGRESS_UPDATED", allProgress));

            MoveFeedbackPayload feedback = new MoveFeedbackPayload(
                    true,
                    target.row(),
                    target.col(),
                    revealedVal,
                    board,
                    validation.errorCells(),
                    mapper.toProgressDto(progress),
                    "Hint applied at row " + (target.row() + 1) + ", column " + (target.col() + 1)
            );
            String token = player.getPlayerToken();
            postCommit.add(() -> sendPrivateBoardMessage(token, "/queue/board", feedback));
            return feedback;
        });
    }

    private CellCoord chooseHintCell(HintRequest req, int[][] board, int[][] solution, int[][] initialGrid, int n) {
        if (req != null && req.row() != null && req.col() != null) {
            int r = req.row();
            int c = req.col();
            if (r >= 0 && r < n && c >= 0 && c < n && initialGrid[r][c] == 0 && board[r][c] != solution[r][c]) {
                return new CellCoord(r, c);
            }
        }
        List<CellCoord> candidates = new ArrayList<>();
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                if (initialGrid[r][c] == 0 && board[r][c] == 0) {
                    candidates.add(new CellCoord(r, c));
                }
            }
        }
        if (candidates.isEmpty()) {
            for (int r = 0; r < n; r++) {
                for (int c = 0; c < n; c++) {
                    if (initialGrid[r][c] == 0 && board[r][c] != solution[r][c]) {
                        candidates.add(new CellCoord(r, c));
                    }
                }
            }
        }
        return candidates.isEmpty() ? null : candidates.get(RANDOM.nextInt(candidates.size()));
    }

    private void updateProgressEntity(MultiplayerPlayerProgress progress, int[][] board, BoardValidationResult validation) {
        progress.setBoardStateJson(mapper.toJson(board));
        progress.setFilledCells(validation.filledCells());
        progress.setCorrectCells(validation.correctCells());
        progress.setCompletionPercentage(validation.completionPercentage());
        progress.setErrorCount(validation.errorCount());
    }

    private MatchResultDto finalizeFirstCompletionLocked(
            MultiplayerRoom room,
            MultiplayerMatch match,
            RoomPlayer winner,
            MultiplayerPlayerProgress winnerProgress,
            int[][] solution,
            Instant now
    ) {
        if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
            return null;
        }

        long completionMs = Math.max(1L, Duration.between(match.getStartedAt(), now).toMillis());
        winnerProgress.setCompleted(true);
        winnerProgress.setCompletionTimeMs(completionMs);
        winnerProgress.setCompletedAt(now);
        progressRepository.save(winnerProgress);

        match.setMatchStatus(MatchStatus.COMPLETED);
        match.setEndedAt(now);
        matchRepository.save(match);

        room.setStatus(RoomStatus.COMPLETED);
        roomRepository.save(room);

        MatchOutcome outcome = winner.getPlayerSlot() == 1 ? MatchOutcome.PLAYER_1_WIN : MatchOutcome.PLAYER_2_WIN;
        MultiplayerMatchResult result = buildAndSaveResult(
                room, match, outcome, WinReason.FIRST_COMPLETION, winner, completionMs);

        return mapper.toResultDto(result, solution);
    }

    public void expireTimedMatch(Long matchId) {
        MultiplayerMatch lookup = matchRepository.findWithRoomById(matchId).orElse(null);
        if (lookup == null || lookup.getMatchStatus() != MatchStatus.IN_PROGRESS) {
            return;
        }
        String roomCode = lookup.getRoom().getRoomCode();
        executeLockedTx(roomCode, postCommit -> {
            MultiplayerMatch fresh = matchRepository.findById(matchId).orElse(null);
            if (fresh != null && fresh.getMatchStatus() == MatchStatus.IN_PROGRESS) {
                MatchResultDto dto = expireTimedMatchLocked(fresh, Instant.now());
                if (dto != null) {
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", dto));
                }
            }
            return null;
        });
    }

    private MatchResultDto expireTimedMatchLocked(MultiplayerMatch match, Instant now) {
        if (match.getMatchStatus() != MatchStatus.IN_PROGRESS) {
            return null;
        }
        MultiplayerRoom room = match.getRoom();
        List<MultiplayerPlayerProgress> progressList = progressRepository.findByMatchId(match.getId());
        MultiplayerPlayerProgress p1Prog = findBySlot(progressList, 1);
        MultiplayerPlayerProgress p2Prog = findBySlot(progressList, 2);

        int p1Correct = p1Prog != null ? p1Prog.getCorrectCells() : 0;
        int p2Correct = p2Prog != null ? p2Prog.getCorrectCells() : 0;

        MatchOutcome outcome;
        WinReason reason;
        RoomPlayer winner = null;
        if (p1Correct > p2Correct) {
            outcome = MatchOutcome.PLAYER_1_WIN;
            reason = WinReason.TIME_EXPIRED_MORE_CELLS;
            winner = p1Prog.getRoomPlayer();
        } else if (p2Correct > p1Correct) {
            outcome = MatchOutcome.PLAYER_2_WIN;
            reason = WinReason.TIME_EXPIRED_MORE_CELLS;
            winner = p2Prog.getRoomPlayer();
        } else {
            outcome = MatchOutcome.DRAW;
            reason = WinReason.TIME_EXPIRED_TIE;
        }

        match.setMatchStatus(MatchStatus.EXPIRED);
        match.setEndedAt(now);
        matchRepository.save(match);

        room.setStatus(RoomStatus.COMPLETED);
        roomRepository.save(room);

        long matchDurationMs = Math.max(0L, Duration.between(match.getStartedAt(), now).toMillis());
        MultiplayerMatchResult result = buildAndSaveResult(room, match, outcome, reason, winner, matchDurationMs);
        int[][] solution = mapper.parseSolution(match);
        return mapper.toResultDto(result, solution);
    }

    public void leaveRoom(String rawRoomCode, String playerToken) {
        String roomCode = normalizeCode(rawRoomCode);
        executeLockedTx(roomCode, postCommit -> {
            RoomPlayer leavingPlayer = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom room = leavingPlayer.getRoom();
            Instant now = Instant.now();

            leavingPlayer.setConnectionStatus(ConnectionStatus.LEFT);
            leavingPlayer.setReady(false);
            leavingPlayer.setSessionId(null);
            playerRepository.save(leavingPlayer);

            if (room.getStatus() == RoomStatus.WAITING) {
                if (leavingPlayer.isHost()) {
                    room.setStatus(RoomStatus.CANCELLED);
                    roomRepository.save(room);
                    List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
                    RoomSnapshotDto snap = mapper.toRoomSnapshot(room, players, null);
                    postCommit.add(() -> broadcastEvent(roomCode, "ROOM_CANCELLED", snap));
                } else {
                    List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
                    RoomSnapshotDto snap = mapper.toRoomSnapshot(room, players, null);
                    postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_LEFT", snap));
                }
                return null;
            }

            if (room.getStatus() == RoomStatus.IN_PROGRESS) {
                Optional<MultiplayerMatch> matchOpt = matchRepository.findByRoomId(room.getId());
                if (matchOpt.isPresent() && matchOpt.get().getMatchStatus() == MatchStatus.IN_PROGRESS) {
                    MultiplayerMatch match = matchOpt.get();
                    List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
                    RoomPlayer remaining = players.stream()
                            .filter(p -> !p.getId().equals(leavingPlayer.getId()) && p.getConnectionStatus() != ConnectionStatus.LEFT)
                            .findFirst()
                            .orElse(null);

                    MatchOutcome outcome;
                    WinReason reason;
                    if (remaining != null) {
                        outcome = remaining.getPlayerSlot() == 1 ? MatchOutcome.PLAYER_1_WIN : MatchOutcome.PLAYER_2_WIN;
                        reason = WinReason.OPPONENT_LEFT;
                        match.setMatchStatus(MatchStatus.COMPLETED);
                        room.setStatus(RoomStatus.COMPLETED);
                    } else {
                        outcome = MatchOutcome.CANCELLED;
                        reason = WinReason.CANCELLED;
                        match.setMatchStatus(MatchStatus.CANCELLED);
                        room.setStatus(RoomStatus.CANCELLED);
                    }
                    match.setEndedAt(now);
                    matchRepository.save(match);
                    roomRepository.save(room);

                    long durationMs = Math.max(0L, Duration.between(match.getStartedAt(), now).toMillis());
                    MultiplayerMatchResult result = buildAndSaveResult(room, match, outcome, reason, remaining, durationMs);
                    int[][] solution = mapper.parseSolution(match);
                    MatchResultDto dto = mapper.toResultDto(result, solution);
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", dto));
                }
            }
            return null;
        });
    }

    public RoomSnapshotDto requestRematch(String rawRoomCode, String playerToken) {
        String roomCode = normalizeCode(rawRoomCode);
        return executeLockedTx(roomCode, postCommit -> {
            RoomPlayer requester = roomAuthService.requireRoomMember(roomCode, playerToken);
            MultiplayerRoom oldRoom = requester.getRoom();
            if (oldRoom.getStatus() != RoomStatus.COMPLETED && oldRoom.getStatus() != RoomStatus.EXPIRED) {
                throw new RoomStateException("Rematch is only available after the match ends.");
            }

            requester.setRematchRequested(true);
            playerRepository.save(requester);

            List<RoomPlayer> oldPlayers = playerRepository.findByRoomIdOrderByPlayerSlotAsc(oldRoom.getId());
            Optional<MultiplayerRoom> existingRematch = roomRepository.findByRematchParentRoomId(oldRoom.getId());
            if (existingRematch.isPresent()) {
                return mapper.toRoomSnapshot(oldRoom, oldPlayers, existingRematch.get().getRoomCode());
            }

            List<RoomPlayer> activePlayers = oldPlayers.stream()
                    .filter(p -> p.getConnectionStatus() != ConnectionStatus.LEFT)
                    .toList();

            boolean bothRequested = activePlayers.size() == 2 && activePlayers.stream().allMatch(RoomPlayer::isRematchRequested);
            if (!bothRequested) {
                RoomSnapshotDto snap = mapper.toRoomSnapshot(oldRoom, oldPlayers, null);
                postCommit.add(() -> broadcastEvent(roomCode, "REMATCH_REQUESTED", snap));
                return snap;
            }

            Instant now = Instant.now();
            String newRoomCode = generateUniqueRoomCode();
            MultiplayerRoom newRoom = new MultiplayerRoom();
            newRoom.setRoomCode(newRoomCode);
            newRoom.setGameType(oldRoom.getGameType());
            newRoom.setGridSize(oldRoom.getGridSize());
            newRoom.setDifficulty(oldRoom.getDifficulty());
            newRoom.setTimerEnabled(oldRoom.isTimerEnabled());
            newRoom.setTimerDurationSeconds(oldRoom.getTimerDurationSeconds());
            newRoom.setStatus(RoomStatus.WAITING);
            newRoom.setMaxPlayers(2);
            newRoom.setRematchParentRoomId(oldRoom.getId());
            newRoom.setExpiresAt(now.plus(Duration.ofMinutes(properties.getWaitingRoomTtlMinutes())));
            newRoom = roomRepository.save(newRoom);

            List<RoomPlayer> newPlayers = new ArrayList<>();
            for (RoomPlayer oldP : activePlayers) {
                RoomPlayer np = new RoomPlayer();
                np.setRoom(newRoom);
                np.setPlayerSlot(oldP.getPlayerSlot());
                np.setPlayerName(oldP.getPlayerName());
                np.setPlayerToken(roomAuthService.generatePlayerToken());
                np.setHost(oldP.isHost());
                np.setReady(false);
                np.setConnectionStatus(ConnectionStatus.ONLINE);
                np.setLastSeenAt(now);
                np = playerRepository.save(np);
                if (np.isHost()) {
                    newRoom.setHostPlayerId(np.getId());
                }
                newPlayers.add(np);
            }
            roomRepository.save(newRoom);

            RoomSnapshotDto newSnapshot = mapper.toRoomSnapshot(newRoom, newPlayers, null);
            for (int i = 0; i < activePlayers.size(); i++) {
                String oldToken = activePlayers.get(i).getPlayerToken();
                RoomPlayer np = newPlayers.get(i);
                RoomJoinedResponse resp = new RoomJoinedResponse(
                        newRoomCode, np.getPlayerSlot(), np.getPlayerToken(), np.getPlayerName(), newSnapshot);
                postCommit.add(() -> sendPrivateBoardMessage(oldToken, "/queue/rematch", resp));
            }

            RoomSnapshotDto oldSnapshot = mapper.toRoomSnapshot(oldRoom, oldPlayers, newRoomCode);
            postCommit.add(() -> broadcastEvent(roomCode, "REMATCH_CREATED", oldSnapshot));
            return oldSnapshot;
        });
    }

    @Transactional(readOnly = true)
    public RoomJoinedResponse fetchRematchCredentials(String rawOldRoomCode, String oldPlayerToken) {
        String oldRoomCode = normalizeCode(rawOldRoomCode);
        RoomPlayer oldPlayer = roomAuthService.requireRoomMember(oldRoomCode, oldPlayerToken);
        MultiplayerRoom newRoom = roomRepository.findByRematchParentRoomId(oldPlayer.getRoom().getId())
                .orElseThrow(() -> new RoomNotFoundException("Rematch room has not been created yet."));

        List<RoomPlayer> newPlayers = playerRepository.findByRoomIdOrderByPlayerSlotAsc(newRoom.getId());
        RoomPlayer newPlayer = newPlayers.stream()
                .filter(p -> p.getPlayerSlot() == oldPlayer.getPlayerSlot())
                .findFirst()
                .orElseThrow(() -> new UnauthorizedRoomAccessException("Player slot not found in rematch room."));

        return new RoomJoinedResponse(
                newRoom.getRoomCode(),
                newPlayer.getPlayerSlot(),
                newPlayer.getPlayerToken(),
                newPlayer.getPlayerName(),
                mapper.toRoomSnapshot(newRoom, newPlayers, null)
        );
    }

    public void handleWebSocketConnect(String sessionId, RoomPrincipal principal) {
        if (principal == null || sessionId == null) return;
        String roomCode = principal.getRoomCode();
        executeLockedTx(roomCode, postCommit -> {
            playerRepository.findById(principal.getPlayerId()).ifPresent(player -> {
                boolean wasDisconnected = player.getConnectionStatus() == ConnectionStatus.DISCONNECTED;
                player.setSessionId(sessionId);
                player.setConnectionStatus(ConnectionStatus.ONLINE);
                player.setDisconnectedAt(null);
                player.setLastSeenAt(Instant.now());
                playerRepository.save(player);

                List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(player.getRoom().getId());
                RoomSnapshotDto snapshot = mapper.toRoomSnapshot(player.getRoom(), players, null);
                if (wasDisconnected) {
                    Map<String, Object> payload = Map.of(
                            "slot", player.getPlayerSlot(),
                            "name", player.getPlayerName(),
                            "room", snapshot
                    );
                    postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_RECONNECTED", payload));
                }
            });
            return null;
        });
    }

    public void handleWebSocketDisconnect(String sessionId) {
        if (sessionId == null) return;
        Optional<RoomPlayer> playerOpt = playerRepository.findBySessionId(sessionId);
        if (playerOpt.isEmpty()) return;

        String roomCode = playerOpt.get().getRoom().getRoomCode();
        executeLockedTx(roomCode, postCommit -> {
            RoomPlayer player = playerRepository.findBySessionId(sessionId).orElse(null);
            if (player == null || player.getConnectionStatus() == ConnectionStatus.LEFT) {
                return null;
            }
            Instant now = Instant.now();
            player.setSessionId(null);
            player.setConnectionStatus(ConnectionStatus.DISCONNECTED);
            player.setDisconnectedAt(now);
            playerRepository.save(player);

            List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(player.getRoom().getId());
            RoomSnapshotDto snapshot = mapper.toRoomSnapshot(player.getRoom(), players, null);
            Map<String, Object> payload = Map.of(
                    "slot", player.getPlayerSlot(),
                    "name", player.getPlayerName(),
                    "graceSeconds", properties.getDisconnectGraceSeconds(),
                    "room", snapshot
            );
            postCommit.add(() -> broadcastEvent(roomCode, "PLAYER_DISCONNECTED", payload));
            return null;
        });
    }

    public void handleDisconnectTimeout(Long roomPlayerId) {
        RoomPlayer disconnected = playerRepository.findWithRoomById(roomPlayerId).orElse(null);
        if (disconnected == null || disconnected.getConnectionStatus() != ConnectionStatus.DISCONNECTED) {
            return;
        }
        String roomCode = disconnected.getRoom().getRoomCode();
        executeLockedTx(roomCode, postCommit -> {
            RoomPlayer fresh = playerRepository.findById(roomPlayerId).orElse(null);
            if (fresh == null || fresh.getConnectionStatus() != ConnectionStatus.DISCONNECTED) {
                return null;
            }
            MultiplayerRoom room = fresh.getRoom();
            Instant now = Instant.now();

            if (room.getStatus() == RoomStatus.IN_PROGRESS) {
                Optional<MultiplayerMatch> matchOpt = matchRepository.findByRoomId(room.getId());
                if (matchOpt.isPresent() && matchOpt.get().getMatchStatus() == MatchStatus.IN_PROGRESS) {
                    MultiplayerMatch match = matchOpt.get();
                    List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId());
                    RoomPlayer opponent = players.stream()
                            .filter(p -> !p.getId().equals(fresh.getId()) && p.getConnectionStatus() == ConnectionStatus.ONLINE)
                            .findFirst()
                            .orElse(null);

                    MatchOutcome outcome = opponent != null
                            ? (opponent.getPlayerSlot() == 1 ? MatchOutcome.PLAYER_1_WIN : MatchOutcome.PLAYER_2_WIN)
                            : MatchOutcome.CANCELLED;
                    WinReason reason = opponent != null ? WinReason.DISCONNECT_TIMEOUT : WinReason.CANCELLED;

                    match.setMatchStatus(opponent != null ? MatchStatus.COMPLETED : MatchStatus.CANCELLED);
                    match.setEndedAt(now);
                    matchRepository.save(match);

                    room.setStatus(opponent != null ? RoomStatus.COMPLETED : RoomStatus.CANCELLED);
                    roomRepository.save(room);

                    long durationMs = Math.max(0L, Duration.between(match.getStartedAt(), now).toMillis());
                    MultiplayerMatchResult result = buildAndSaveResult(room, match, outcome, reason, opponent, durationMs);
                    int[][] solution = mapper.parseSolution(match);
                    MatchResultDto dto = mapper.toResultDto(result, solution);
                    postCommit.add(() -> broadcastEvent(roomCode, "MATCH_FINISHED", dto));
                }
            } else if (room.getStatus() == RoomStatus.WAITING && fresh.isHost()) {
                room.setStatus(RoomStatus.EXPIRED);
                roomRepository.save(room);
                RoomSnapshotDto snap = mapper.toRoomSnapshot(
                        room, playerRepository.findByRoomIdOrderByPlayerSlotAsc(room.getId()), null);
                postCommit.add(() -> broadcastEvent(roomCode, "ROOM_EXPIRED", snap));
            }
            return null;
        });
    }

    public void expireWaitingRoom(Long roomId) {
        MultiplayerRoom room = roomRepository.findById(roomId).orElse(null);
        if (room == null || room.getStatus() != RoomStatus.WAITING) {
            return;
        }
        String roomCode = room.getRoomCode();
        executeLockedTx(roomCode, postCommit -> {
            MultiplayerRoom fresh = roomRepository.findById(roomId).orElse(null);
            if (fresh != null && fresh.getStatus() == RoomStatus.WAITING) {
                fresh.setStatus(RoomStatus.EXPIRED);
                roomRepository.save(fresh);
                List<RoomPlayer> players = playerRepository.findByRoomIdOrderByPlayerSlotAsc(fresh.getId());
                RoomSnapshotDto snap = mapper.toRoomSnapshot(fresh, players, null);
                postCommit.add(() -> broadcastEvent(roomCode, "ROOM_EXPIRED", snap));
            }
            return null;
        });
    }

    @Transactional(readOnly = true)
    public List<MatchResultDto> getMatchHistory(int limit) {
        int clamped = Math.max(1, Math.min(limit, 50));
        return resultRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, clamped)).stream()
                .map(r -> mapper.toResultDto(r, null))
                .toList();
    }

    private MultiplayerMatchResult buildAndSaveResult(
            MultiplayerRoom room,
            MultiplayerMatch match,
            MatchOutcome outcome,
            WinReason winReason,
            RoomPlayer winner,
            long matchDurationMs
    ) {
        Optional<MultiplayerMatchResult> existing = resultRepository.findByMatchId(match.getId());
        if (existing.isPresent()) {
            return existing.get();
        }

        List<MultiplayerPlayerProgress> progressList = progressRepository.findByMatchId(match.getId());
        MultiplayerPlayerProgress p1 = findBySlot(progressList, 1);
        MultiplayerPlayerProgress p2 = findBySlot(progressList, 2);

        MultiplayerMatchResult result = new MultiplayerMatchResult();
        result.setMatch(match);
        result.setRoomCode(room.getRoomCode());
        result.setGameType(match.getGameType());
        result.setGridSize(match.getGridSize());
        result.setDifficulty(match.getDifficulty());
        result.setTimerEnabled(match.isTimerEnabled());
        result.setTimerDurationSeconds(match.getTimerDurationSeconds());
        result.setOutcome(outcome);
        result.setWinReason(winReason);
        result.setWinnerRoomPlayerId(winner != null ? winner.getId() : null);
        result.setWinnerName(winner != null ? winner.getPlayerName() : null);

        result.setPlayer1Name(p1 != null ? p1.getRoomPlayer().getPlayerName() : "Player 1");
        result.setPlayer1CorrectCells(p1 != null ? p1.getCorrectCells() : 0);
        result.setPlayer1CompletionPct(p1 != null ? p1.getCompletionPercentage() : BigDecimal.ZERO);
        result.setPlayer1CompletionTimeMs(p1 != null ? p1.getCompletionTimeMs() : null);

        result.setPlayer2Name(p2 != null ? p2.getRoomPlayer().getPlayerName() : "Player 2");
        result.setPlayer2CorrectCells(p2 != null ? p2.getCorrectCells() : 0);
        result.setPlayer2CompletionPct(p2 != null ? p2.getCompletionPercentage() : BigDecimal.ZERO);
        result.setPlayer2CompletionTimeMs(p2 != null ? p2.getCompletionTimeMs() : null);

        result.setTotalCells(match.getGridSize() * match.getGridSize());
        result.setMatchDurationMs(matchDurationMs);
        return resultRepository.save(result);
    }

    private MultiplayerPlayerProgress findBySlot(List<MultiplayerPlayerProgress> list, int slot) {
        return list.stream()
                .filter(p -> p.getRoomPlayer().getPlayerSlot() == slot)
                .findFirst()
                .orElse(null);
    }

    private List<PlayerProgressPublicDto> collectSortedProgress(Long matchId) {
        return progressRepository.findByMatchId(matchId).stream()
                .map(mapper::toProgressDto)
                .sorted(Comparator.comparingInt(PlayerProgressPublicDto::slot))
                .toList();
    }

    public void broadcastEvent(String roomCode, String eventType, Object payload) {
        MatchEventPayload event = new MatchEventPayload(eventType, roomCode, Instant.now().toEpochMilli(), payload);
        messagingTemplate.convertAndSend("/topic/room/" + roomCode, event);
    }

    private void sendPrivateBoardMessage(String playerToken, String queueDestination, Object payload) {
        messagingTemplate.convertAndSendToUser(playerToken, queueDestination, payload);
    }

    private Integer validateTimerConfig(boolean timerEnabled, Integer durationMinutes) {
        if (!timerEnabled) {
            return null;
        }
        if (durationMinutes == null
                || durationMinutes < properties.getMinTimerMinutes()
                || durationMinutes > properties.getMaxTimerMinutes()) {
            throw new RoomStateException("Timer duration must be between "
                    + properties.getMinTimerMinutes() + " and " + properties.getMaxTimerMinutes() + " minutes.");
        }
        return durationMinutes * 60;
    }

    private String generateUniqueRoomCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(ROOM_CODE_ALPHABET.charAt(RANDOM.nextInt(ROOM_CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!roomRepository.existsByRoomCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate unique room code.");
    }

    private MultiplayerRoom findRoomOrThrow(String roomCode) {
        return roomRepository.findByRoomCode(roomCode)
                .orElseThrow(() -> new RoomNotFoundException("Room " + roomCode + " does not exist."));
    }

    private String normalizeCode(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new RoomNotFoundException("Room code is required.");
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }
}
