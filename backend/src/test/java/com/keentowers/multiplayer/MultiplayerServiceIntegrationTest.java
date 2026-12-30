package com.keentowers.multiplayer;

import com.keentowers.multiplayer.domain.entity.MultiplayerMatch;
import com.keentowers.multiplayer.domain.entity.RoomPlayer;
import com.keentowers.multiplayer.domain.enums.*;
import com.keentowers.multiplayer.dto.*;
import com.keentowers.multiplayer.exception.RoomStateException;
import com.keentowers.multiplayer.exception.UnauthorizedRoomAccessException;
import com.keentowers.multiplayer.repository.MultiplayerMatchRepository;
import com.keentowers.multiplayer.repository.RoomPlayerRepository;
import com.keentowers.multiplayer.security.RoomPrincipal;
import com.keentowers.multiplayer.service.MatchService;
import com.keentowers.multiplayer.service.MultiplayerMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class MultiplayerServiceIntegrationTest {

    @Autowired
    private MatchService matchService;

    @Autowired
    private MultiplayerMatchRepository matchRepository;

    @Autowired
    private RoomPlayerRepository playerRepository;

    @Autowired
    private MultiplayerMapper mapper;

    @Test
    void fullOnlineMatchFlowWithIndependentBoardsAndSecurity() {
        RoomJoinedResponse p1 = matchService.createRoom(new CreateRoomRequest(
                "Alice", GameType.COMBINED, 4, Difficulty.MEDIUM, true, 10));
        assertThat(p1.roomCode()).hasSize(6);
        assertThat(p1.playerSlot()).isEqualTo(1);

        RoomJoinedResponse p2 = matchService.joinRoom(p1.roomCode(), new JoinRoomRequest("Bob"));
        assertThat(p2.playerSlot()).isEqualTo(2);

        // 3rd player cannot join
        assertThatThrownBy(() -> matchService.joinRoom(p1.roomCode(), new JoinRoomRequest("Mallory")))
                .isInstanceOf(RoomStateException.class);

        // Only Player 1 ready -> match must NOT start yet
        RoomSnapshotDto afterP1Ready = matchService.setReady(p1.roomCode(), p1.playerToken(), true);
        assertThat(afterP1Ready.status()).isEqualTo(RoomStatus.WAITING);

        // Player 2 ready -> match starts once
        RoomSnapshotDto afterP2Ready = matchService.setReady(p1.roomCode(), p2.playerToken(), true);
        assertThat(afterP2Ready.status()).isEqualTo(RoomStatus.IN_PROGRESS);

        PrivateBoardSyncPayload p1Sync = matchService.reconnectAndSync(p1.roomCode(), p1.playerToken());
        PrivateBoardSyncPayload p2Sync = matchService.reconnectAndSync(p1.roomCode(), p2.playerToken());

        // Same immutable puzzle config distributed to both, no solution exposed
        assertThat(p1Sync.puzzle()).isEqualTo(p2Sync.puzzle());
        assertThat(p1Sync.result()).isNull();

        // Unauthorized token rejected
        assertThatThrownBy(() -> matchService.submitMove(p1.roomCode(), "invalid-token", new MoveRequest(0, 0, 1)))
                .isInstanceOf(UnauthorizedRoomAccessException.class);

        // Player 1 makes a move; Player 2's board remains untouched
        MultiplayerMatch match = matchRepository.findByRoomRoomCode(p1.roomCode()).orElseThrow();
        int[][] solution = mapper.parseSolution(match);
        int targetRow = 0;
        int targetCol = 0;
        for (int r = 0; r < 4; r++) {
            for (int c = 0; c < 4; c++) {
                if (p1Sync.puzzle().initialGrid()[r][c] == 0) {
                    targetRow = r;
                    targetCol = c;
                    break;
                }
            }
        }
        matchService.submitMove(p1.roomCode(), p1.playerToken(),
                new MoveRequest(targetRow, targetCol, solution[targetRow][targetCol]));

        PrivateBoardSyncPayload p2After = matchService.reconnectAndSync(p1.roomCode(), p2.playerToken());
        assertThat(p2After.yourBoard()[targetRow][targetCol])
                .isEqualTo(p2Sync.puzzle().initialGrid()[targetRow][targetCol]);

        // Submitting wrong full board must NOT declare victory
        int[][] wrongBoard = new int[4][4];
        for (int r = 0; r < 4; r++) {
            for (int c = 0; c < 4; c++) {
                wrongBoard[r][c] = 1;
            }
        }
        MoveFeedbackPayload rejected = matchService.submitFullBoard(p1.roomCode(), p2.playerToken(), new SubmitBoardRequest(wrongBoard));
        assertThat(rejected.accepted()).isFalse();
        assertThat(matchService.getRoomSnapshot(p1.roomCode()).status()).isEqualTo(RoomStatus.IN_PROGRESS);

        // Player 1 submits valid full solution -> declared winner
        MoveFeedbackPayload winFeedback = matchService.submitFullBoard(p1.roomCode(), p1.playerToken(), new SubmitBoardRequest(solution));
        assertThat(winFeedback.accepted()).isTrue();
        assertThat(winFeedback.yourProgress().completed()).isTrue();
        assertThat(matchService.getRoomSnapshot(p1.roomCode()).status()).isEqualTo(RoomStatus.COMPLETED);

        // Result persisted in history
        List<MatchResultDto> history = matchService.getMatchHistory(10);
        assertThat(history).anyMatch(r -> r.roomCode().equals(p1.roomCode()) && r.outcome() == MatchOutcome.PLAYER_1_WIN);

        // Rematch flow
        RoomSnapshotDto rematchStep1 = matchService.requestRematch(p1.roomCode(), p1.playerToken());
        assertThat(rematchStep1.rematchRoomCode()).isNull();
        RoomSnapshotDto rematchStep2 = matchService.requestRematch(p1.roomCode(), p2.playerToken());
        assertThat(rematchStep2.rematchRoomCode()).isNotBlank();

        RoomJoinedResponse p1Rematch = matchService.fetchRematchCredentials(p1.roomCode(), p1.playerToken());
        assertThat(p1Rematch.roomCode()).isEqualTo(rematchStep2.rematchRoomCode());
    }

    @Test
    void simultaneousCompletionResolvesSafelyToSingleWinner() throws Exception {
        RoomJoinedResponse p1 = matchService.createRoom(new CreateRoomRequest(
                "Concurrent1", GameType.KEEN, 4, Difficulty.HARD, false, null));
        RoomJoinedResponse p2 = matchService.joinRoom(p1.roomCode(), new JoinRoomRequest("Concurrent2"));
        matchService.setReady(p1.roomCode(), p1.playerToken(), true);
        matchService.setReady(p1.roomCode(), p2.playerToken(), true);

        MultiplayerMatch match = matchRepository.findByRoomRoomCode(p1.roomCode()).orElseThrow();
        int[][] solution = mapper.parseSolution(match);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch gate = new CountDownLatch(1);
        Callable<Boolean> submit1 = () -> {
            gate.await();
            try {
                return matchService.submitFullBoard(p1.roomCode(), p1.playerToken(), new SubmitBoardRequest(solution)).accepted();
            } catch (RoomStateException alreadyEnded) {
                return false;
            }
        };
        Callable<Boolean> submit2 = () -> {
            gate.await();
            try {
                return matchService.submitFullBoard(p1.roomCode(), p2.playerToken(), new SubmitBoardRequest(solution)).accepted();
            } catch (RoomStateException alreadyEnded) {
                return false;
            }
        };

        Future<Boolean> f1 = pool.submit(submit1);
        Future<Boolean> f2 = pool.submit(submit2);
        gate.countDown();
        boolean r1 = f1.get(10, TimeUnit.SECONDS);
        boolean r2 = f2.get(10, TimeUnit.SECONDS);
        pool.shutdown();

        assertThat(r1 ^ r2).isTrue();
        PrivateBoardSyncPayload sync = matchService.reconnectAndSync(p1.roomCode(), p1.playerToken());
        assertThat(sync.result()).isNotNull();
        assertThat(sync.result().winReason()).isEqualTo(WinReason.FIRST_COMPLETION);
    }

    @Test
    void timedExpiryComparesCorrectCellsAndDeclaresDrawWhenEqual() {
        RoomJoinedResponse p1 = matchService.createRoom(new CreateRoomRequest(
                "TimerA", GameType.TOWERS, 4, Difficulty.HARD, true, 5));
        RoomJoinedResponse p2 = matchService.joinRoom(p1.roomCode(), new JoinRoomRequest("TimerB"));
        matchService.setReady(p1.roomCode(), p1.playerToken(), true);
        matchService.setReady(p1.roomCode(), p2.playerToken(), true);

        MultiplayerMatch match = matchRepository.findByRoomRoomCode(p1.roomCode()).orElseThrow();
        matchService.expireTimedMatch(match.getId());

        PrivateBoardSyncPayload sync = matchService.reconnectAndSync(p1.roomCode(), p1.playerToken());
        assertThat(sync.result()).isNotNull();
        assertThat(sync.result().outcome()).isEqualTo(MatchOutcome.DRAW);
        assertThat(sync.result().winReason()).isEqualTo(WinReason.TIME_EXPIRED_TIE);
    }

    @Test
    void disconnectPreservesBoardAndReconnectRestoresProgress() {
        RoomJoinedResponse p1 = matchService.createRoom(new CreateRoomRequest(
                "Reconn1", GameType.KEEN, 4, Difficulty.EASY, false, null));
        RoomJoinedResponse p2 = matchService.joinRoom(p1.roomCode(), new JoinRoomRequest("Reconn2"));
        matchService.setReady(p1.roomCode(), p1.playerToken(), true);
        matchService.setReady(p1.roomCode(), p2.playerToken(), true);

        MultiplayerMatch match = matchRepository.findByRoomRoomCode(p1.roomCode()).orElseThrow();
        int[][] solution = mapper.parseSolution(match);
        PrivateBoardSyncPayload initial = matchService.reconnectAndSync(p1.roomCode(), p1.playerToken());

        int targetR = -1, targetC = -1;
        for (int r = 0; r < 4 && targetR == -1; r++) {
            for (int c = 0; c < 4; c++) {
                if (initial.puzzle().initialGrid()[r][c] == 0) {
                    targetR = r;
                    targetC = c;
                    break;
                }
            }
        }
        matchService.submitMove(p1.roomCode(), p1.playerToken(), new MoveRequest(targetR, targetC, solution[targetR][targetC]));

        RoomPlayer p1Entity = playerRepository.findByRoomRoomCodeAndPlayerToken(p1.roomCode(), p1.playerToken()).orElseThrow();
        matchService.handleWebSocketConnect("ws-sess-1", new RoomPrincipal(
                p1.roomCode(), p1Entity.getRoom().getId(), p1Entity.getId(), 1, "Reconn1", p1.playerToken()));
        matchService.handleWebSocketDisconnect("ws-sess-1");

        RoomSnapshotDto whileDisconnected = matchService.getRoomSnapshot(p1.roomCode());
        assertThat(whileDisconnected.players().get(0).connectionStatus()).isEqualTo(ConnectionStatus.DISCONNECTED);

        PrivateBoardSyncPayload restored = matchService.reconnectAndSync(p1.roomCode(), p1.playerToken());
        assertThat(restored.yourBoard()[targetR][targetC]).isEqualTo(solution[targetR][targetC]);
        assertThat(restored.room().players().get(0).connectionStatus()).isEqualTo(ConnectionStatus.ONLINE);
    }
}
