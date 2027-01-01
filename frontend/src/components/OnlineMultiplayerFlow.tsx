import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lightbulb,
  LogOut,
  RefreshCw,
  Send,
  ShieldCheck,
  Trophy,
  Undo2,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { multiplayerApi } from '../services/multiplayerApi';
import { MultiplayerStompClient } from '../services/stompClient';
import {
  CellCoord,
  Difficulty,
  GameType,
  MatchEventPayload,
  MatchResultDto,
  MatchStartPayload,
  MoveFeedbackPayload,
  PlayerProgressPublicDto,
  PuzzlePublicConfig,
  RoomJoinedResponse,
  RoomSnapshotDto,
  TimerConfig,
  TimerSyncPayload,
} from '../types/multiplayer';
import { PuzzleGrid } from './PuzzleGrid';
import { TimerConfigModal } from './TimerConfigModal';
import { TowerMap3D } from './TowerMap3D';

const SESSION_KEY = 'keen_towers_online_session';

interface StoredSession {
  roomCode: string;
  playerToken: string;
  playerSlot: number;
  playerName: string;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((r) => [...r]);
}

interface OnlineMultiplayerFlowProps {
  onExit: () => void;
}

export const OnlineMultiplayerFlow: React.FC<OnlineMultiplayerFlowProps> = ({ onExit }) => {
  // Setup / lobby state
  const [step, setStep] = useState<'LOBBY' | 'TIMER_PROMPT' | 'ROOM'>('LOBBY');
  const [playerName, setPlayerName] = useState<string>('Player');
  const [gameType, setGameType] = useState<GameType>('COMBINED');
  const [gridSize, setGridSize] = useState<number>(4);
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [joinCode, setJoinCode] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Active room & match state
  const [session, setSession] = useState<StoredSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      return null;
    }
  });
  const [room, setRoom] = useState<RoomSnapshotDto | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const [puzzle, setPuzzle] = useState<PuzzlePublicConfig | null>(null);
  const [board, setBoard] = useState<number[][]>([]);
  const [undoStack, setUndoStack] = useState<number[][][]>([]);
  const [selectedCell, setSelectedCell] = useState<CellCoord | null>(null);
  const [errorCells, setErrorCells] = useState<CellCoord[]>([]);
  const [yourProgress, setYourProgress] = useState<PlayerProgressPublicDto | null>(null);
  const [opponentProgress, setOpponentProgress] = useState<PlayerProgressPublicDto | null>(null);
  const [timerSync, setTimerSync] = useState<TimerSyncPayload | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState<number>(0);
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');
  const [noticeBanner, setNoticeBanner] = useState<string>('');
  const [result, setResult] = useState<MatchResultDto | null>(null);
  const [showSolution, setShowSolution] = useState<boolean>(false);

  const stompRef = useRef<MultiplayerStompClient | null>(null);

  const persistSession = (s: StoredSession | null) => {
    setSession(s);
    if (s) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  };

  const applyPrivateSync = useCallback((sync: Awaited<ReturnType<typeof multiplayerApi.reconnectAndSync>>) => {
    setRoom(sync.room);
    setPuzzle(sync.puzzle);
    if (sync.yourBoard) {
      setBoard(sync.yourBoard);
    }
    setErrorCells(sync.errorCells ?? []);
    setYourProgress(sync.yourProgress);
    setOpponentProgress(sync.opponentProgress);
    setTimerSync(sync.timer);
    setResult(sync.result);
    setShowSolution(false);
    setStep('ROOM');
  }, []);

  const enterJoinedRoom = useCallback(
    async (joined: RoomJoinedResponse) => {
      const nextSession: StoredSession = {
        roomCode: joined.roomCode,
        playerToken: joined.playerToken,
        playerSlot: joined.playerSlot,
        playerName: joined.playerName,
      };
      persistSession(nextSession);
      setRoom(joined.room);
      setPuzzle(null);
      setBoard([]);
      setUndoStack([]);
      setSelectedCell(null);
      setErrorCells([]);
      setYourProgress(null);
      setOpponentProgress(null);
      setTimerSync(null);
      setResult(null);
      setNoticeBanner('');
      setFeedbackMsg('');
      setShowSolution(false);
      setStep('ROOM');
    },
    []
  );

  // Manage STOMP connection whenever session & ROOM view are active
  useEffect(() => {
    if (step !== 'ROOM' || !session) return;

    const client = new MultiplayerStompClient();
    stompRef.current = client;

    client.connect(session.roomCode, session.playerToken, {
      onConnected: () => {
        setWsConnected(true);
        setErrorMsg('');
        void multiplayerApi
          .reconnectAndSync(session.roomCode, session.playerToken)
          .then(applyPrivateSync)
          .catch(() => {
            // ignore transient sync failure during room teardown
          });
      },
      onDisconnected: () => {
        setWsConnected(false);
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
      onPrivateBoardFeedback: (fb: MoveFeedbackPayload) => {
        if (fb.board) setBoard(fb.board);
        setErrorCells(fb.errorCells ?? []);
        setYourProgress(fb.yourProgress);
        if (fb.message) setFeedbackMsg(fb.message);
      },
      onPrivateRematch: (joined: RoomJoinedResponse) => {
        void enterJoinedRoom(joined);
      },
      onRoomEvent: (event: MatchEventPayload) => {
        switch (event.eventType) {
          case 'PLAYER_JOINED':
          case 'PLAYER_READY_CHANGED':
          case 'PLAYER_LEFT':
          case 'ROOM_CANCELLED':
          case 'ROOM_EXPIRED':
          case 'REMATCH_REQUESTED': {
            setRoom(event.payload as RoomSnapshotDto);
            if (event.eventType === 'ROOM_EXPIRED') {
              setNoticeBanner('Room expired due to inactivity.');
            } else if (event.eventType === 'ROOM_CANCELLED') {
              setNoticeBanner('Host cancelled the room.');
            }
            break;
          }
          case 'PLAYER_DISCONNECTED': {
            const p = event.payload as { slot: number; name: string; graceSeconds: number; room: RoomSnapshotDto };
            setRoom(p.room);
            if (p.slot !== session.playerSlot) {
              setNoticeBanner(
                `${p.name} disconnected! Their board is preserved for ${p.graceSeconds}s while they reconnect.`
              );
            }
            break;
          }
          case 'PLAYER_RECONNECTED': {
            const p = event.payload as { slot: number; name: string; room: RoomSnapshotDto };
            setRoom(p.room);
            if (p.slot !== session.playerSlot) {
              setNoticeBanner(`${p.name} reconnected to the match!`);
            }
            break;
          }
          case 'MATCH_STARTED': {
            const start = event.payload as MatchStartPayload;
            setPuzzle(start.puzzle);
            setBoard(cloneGrid(start.puzzle.initialGrid));
            setUndoStack([]);
            setSelectedCell(null);
            setErrorCells([]);
            setTimerSync(start.timer);
            setResult(null);
            setNoticeBanner('');
            setFeedbackMsg('Match started! Solve your independent board.');
            const mine = start.players.find((p) => p.slot === session.playerSlot) ?? null;
            const opp = start.players.find((p) => p.slot !== session.playerSlot) ?? null;
            setYourProgress(mine);
            setOpponentProgress(opp);
            setRoom((prev) => (prev ? { ...prev, status: 'IN_PROGRESS' } : prev));
            break;
          }
          case 'PROGRESS_UPDATED': {
            const list = event.payload as PlayerProgressPublicDto[];
            const mine = list.find((p) => p.slot === session.playerSlot) ?? null;
            const opp = list.find((p) => p.slot !== session.playerSlot) ?? null;
            if (mine) setYourProgress(mine);
            if (opp) setOpponentProgress(opp);
            break;
          }
          case 'TIMER_SYNC': {
            setTimerSync(event.payload as TimerSyncPayload);
            break;
          }
          case 'MATCH_FINISHED': {
            const finalResult = event.payload as MatchResultDto;
            setResult(finalResult);
            setRoom((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
            break;
          }
          case 'REMATCH_CREATED': {
            const snap = event.payload as RoomSnapshotDto;
            setRoom(snap);
            if (snap.rematchRoomCode) {
              void multiplayerApi
                .fetchRematchCredentials(session.roomCode, session.playerToken)
                .then((joined) => enterJoinedRoom(joined))
                .catch(() => {
                  // handled by /user/queue/rematch if already delivered
                });
            }
            break;
          }
        }
      },
    });

    return () => {
      client.disconnect();
      stompRef.current = null;
      setWsConnected(false);
    };
  }, [step, session, enterJoinedRoom, applyPrivateSync]);

  // Fallback waiting-room sync if WebSocket is still connecting/reconnecting
  useEffect(() => {
    if (step !== 'ROOM' || !session || wsConnected || room?.status !== 'WAITING') return;
    const id = window.setInterval(() => {
      void multiplayerApi
        .reconnectAndSync(session.roomCode, session.playerToken)
        .then(applyPrivateSync)
        .catch(() => {});
    }, 2500);
    return () => window.clearInterval(id);
  }, [step, session, wsConnected, room?.status, applyPrivateSync]);

  // Smooth local clock display synchronized to server TIMER_SYNC
  useEffect(() => {
    if (!timerSync) return;
    const updateClock = () => {
      if (timerSync.timerEnabled && timerSync.remainingSeconds !== null) {
        setDisplaySeconds(timerSync.remainingSeconds);
      } else {
        setDisplaySeconds(timerSync.elapsedSeconds);
      }
    };
    updateClock();
  }, [timerSync]);

  const handleCreateRoomWithTimer = async (timerConfig: TimerConfig) => {
    if (!playerName.trim()) {
      setErrorMsg('Please enter your player name.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const joined = await multiplayerApi.createRoom({
        playerName: playerName.trim(),
        gameType,
        gridSize,
        difficulty,
        timerEnabled: timerConfig.timerEnabled,
        timerDurationMinutes: timerConfig.durationMinutes,
      });
      await enterJoinedRoom(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim() || !joinCode.trim()) {
      setErrorMsg('Enter both your name and the 6-character room code.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const joined = await multiplayerApi.joinRoom(joinCode.trim().toUpperCase(), playerName.trim());
      await enterJoinedRoom(joined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join room');
    } finally {
      setBusy(false);
    }
  };

  const handleReconnectSaved = async () => {
    if (!session) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const sync = await multiplayerApi.reconnectAndSync(session.roomCode, session.playerToken);
      applyPrivateSync(sync);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Previous session expired or unavailable.');
      persistSession(null);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setNoticeBanner(`Share room code: ${room.roomCode}`);
    }
  };

  const handleToggleReady = async () => {
    if (!session || !room) return;
    const me = room.players.find((p) => p.slot === session.playerSlot);
    const nextReady = !(me?.ready ?? false);
    try {
      if (stompRef.current?.isConnected()) {
        stompRef.current.sendReady(nextReady);
      } else {
        const snap = await multiplayerApi.setReady(session.roomCode, session.playerToken, nextReady);
        setRoom(snap);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update ready status');
    }
  };

  const handleCellChange = async (row: number, col: number, value: number) => {
    if (!session || !puzzle || result) return;
    if (puzzle.initialGrid[row][col] !== 0) return;

    const prevBoard = cloneGrid(board);
    const optimistic = cloneGrid(board);
    optimistic[row][col] = value;
    setUndoStack((prev) => [...prev.slice(-29), prevBoard]);
    setBoard(optimistic);

    try {
      if (stompRef.current?.isConnected()) {
        stompRef.current.sendMove(row, col, value);
      } else {
        const fb = await multiplayerApi.submitMove(session.roomCode, session.playerToken, row, col, value);
        setBoard(fb.board);
        setErrorCells(fb.errorCells);
        setYourProgress(fb.yourProgress);
        setFeedbackMsg(fb.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Move rejected');
    }
  };

  const handleUndo = async () => {
    if (!session || undoStack.length === 0 || result) return;
    const prevBoard = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setBoard(prevBoard);
    try {
      const fb = await multiplayerApi.submitFullBoard(session.roomCode, session.playerToken, prevBoard);
      setBoard(fb.board);
      setErrorCells(fb.errorCells);
      setYourProgress(fb.yourProgress);
      setFeedbackMsg('Undid last move.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Undo sync failed');
    }
  };

  const handleHint = async () => {
    if (!session || result) return;
    try {
      if (stompRef.current?.isConnected()) {
        stompRef.current.sendHint(selectedCell?.row, selectedCell?.col);
      } else {
        const fb = await multiplayerApi.requestHint(
          session.roomCode,
          session.playerToken,
          selectedCell?.row,
          selectedCell?.col
        );
        setBoard(fb.board);
        setErrorCells(fb.errorCells);
        setYourProgress(fb.yourProgress);
        setFeedbackMsg(fb.message);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hint failed');
    }
  };

  const handleSubmitSolution = async () => {
    if (!session || result) return;
    try {
      const fb = await multiplayerApi.submitFullBoard(session.roomCode, session.playerToken, board);
      setBoard(fb.board);
      setErrorCells(fb.errorCells);
      setYourProgress(fb.yourProgress);
      setFeedbackMsg(fb.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission rejected');
    }
  };

  const handleLeaveRoom = async () => {
    if (session) {
      try {
        await multiplayerApi.leaveRoom(session.roomCode, session.playerToken);
      } catch {
        // ignore if already expired
      }
    }
    stompRef.current?.disconnect();
    persistSession(null);
    setRoom(null);
    setPuzzle(null);
    setResult(null);
    setStep('LOBBY');
  };

  const handleRequestRematch = async () => {
    if (!session) return;
    try {
      const snap = await multiplayerApi.requestRematch(session.roomCode, session.playerToken);
      setRoom(snap);
      if (snap.rematchRoomCode) {
        const joined = await multiplayerApi.fetchRematchCredentials(session.roomCode, session.playerToken);
        await enterJoinedRoom(joined);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to request rematch');
    }
  };

  if (step === 'TIMER_PROMPT') {
    return (
      <div className="online-lobby-wrap">
        <TimerConfigModal
          mode="ONLINE_MULTIPLAYER"
          confirmLabel={busy ? 'Creating Room...' : 'Create Private Room'}
          onCancel={() => setStep('LOBBY')}
          onConfirm={(cfg) => void handleCreateRoomWithTimer(cfg)}
        />
        {errorMsg && <div className="inline-error">{errorMsg}</div>}
      </div>
    );
  }

  if (step === 'LOBBY') {
    return (
      <div className="online-lobby-wrap">
        <div className="lobby-header">
          <div>
            <h2>Online Multiplayer — Private Rooms</h2>
            <p className="muted-text">
              Play across different devices over the internet with WebSocket STOMP &amp; server-validated boards.
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={onExit}>
            Change Mode
          </button>
        </div>

        {session && (
          <div className="reconnect-banner">
            <div>
              <strong>Active session found:</strong> Room <code>{session.roomCode}</code> as{' '}
              <strong>{session.playerName}</strong>
            </div>
            <div className="reconnect-actions">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => void handleReconnectSaved()}>
                <RefreshCw size={15} /> Reconnect &amp; Restore Progress
              </button>
              <button type="button" className="btn-secondary" onClick={() => persistSession(null)}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="lobby-name-box">
          <label htmlFor="online-player-name">Your Display Name</label>
          <input
            id="online-player-name"
            type="text"
            maxLength={64}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name"
          />
        </div>

        <div className="lobby-columns">
          <div className="lobby-card">
            <h3>Create Private Room</h3>
            <div className="form-grid">
              <div className="setup-group">
                <span className="field-label">Game Type</span>
                <div className="segmented-row">
                  {(['COMBINED', 'KEEN', 'TOWERS'] as GameType[]).map((gt) => (
                    <button
                      key={gt}
                      type="button"
                      className={`seg-btn ${gameType === gt ? 'active' : ''}`}
                      onClick={() => setGameType(gt)}
                    >
                      {gt === 'COMBINED' ? 'Combined' : gt === 'KEEN' ? 'Keen' : 'Towers'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setup-group">
                <span className="field-label">Grid Size</span>
                <div className="segmented-row">
                  {[4, 5, 6, 7].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className={`seg-btn ${gridSize === sz ? 'active' : ''}`}
                      onClick={() => setGridSize(sz)}
                    >
                      {sz}×{sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="setup-group">
                <span className="field-label">Difficulty</span>
                <div className="segmented-row">
                  {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((df) => (
                    <button
                      key={df}
                      type="button"
                      className={`seg-btn ${difficulty === df ? 'active' : ''}`}
                      onClick={() => setDifficulty(df)}
                    >
                      {df === 'EASY' ? 'Easy' : df === 'MEDIUM' ? 'Medium' : 'Hard'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn-primary full-width"
              onClick={() => {
                if (!playerName.trim()) {
                  setErrorMsg('Please enter your player name first.');
                  return;
                }
                setErrorMsg('');
                setStep('TIMER_PROMPT');
              }}
            >
              Configure Timer &amp; Create Room
            </button>
          </div>

          <form className="lobby-card" onSubmit={(e) => void handleJoinRoom(e)}>
            <h3>Join with Room Code</h3>
            <p className="muted-text">Enter the 6-character code shared by Player 1.</p>
            <label>
              Room Code
              <input
                type="text"
                maxLength={16}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="e.g. K7P9M2"
              />
            </label>
            <button type="submit" className="btn-primary full-width" disabled={busy}>
              <UserPlus size={16} /> {busy ? 'Joining...' : 'Join Private Room'}
            </button>
          </form>
        </div>

        {errorMsg && <div className="inline-error">{errorMsg}</div>}
      </div>
    );
  }

  // ROOM VIEW (Waiting Room, In-Progress Match, or Final Winner Screen)
  const me = room?.players.find((p) => p.slot === session?.playerSlot);
  const opponent = room?.players.find((p) => p.slot !== session?.playerSlot);

  return (
    <div className="online-room-shell">
      <div className="match-topbar">
        <div className="room-code-cluster">
          <div>
            <span className="muted-text">Room</span>
            <h2 className="room-code-text">{room?.roomCode}</h2>
          </div>
          <button type="button" className="btn-secondary" onClick={() => void handleCopyCode()}>
            {copiedCode ? <Check size={15} /> : <Copy size={15} />}
            {copiedCode ? 'Copied' : 'Copy Code'}
          </button>
          <span className={`ws-pill ${wsConnected ? 'online' : 'offline'}`}>
            {wsConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
            {wsConnected ? 'Live STOMP' : 'Reconnecting...'}
          </span>
        </div>

        {timerSync && (
          <div className="match-clock-pill">
            <Clock size={18} />
            {timerSync.timerEnabled ? (
              <span>Remaining: {formatSeconds(displaySeconds)}</span>
            ) : (
              <span>Elapsed: {formatSeconds(displaySeconds)} (No Limit)</span>
            )}
          </div>
        )}

        <div className="topbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => session && void multiplayerApi.reconnectAndSync(session.roomCode, session.playerToken).then(applyPrivateSync)}
          >
            <RefreshCw size={15} /> Sync
          </button>
          <button type="button" className="btn-secondary" onClick={() => void handleLeaveRoom()}>
            <LogOut size={15} /> Leave
          </button>
        </div>
      </div>

      {noticeBanner && (
        <div className="notice-banner">
          <AlertTriangle size={16} />
          <span>{noticeBanner}</span>
        </div>
      )}
      {errorMsg && <div className="inline-error">{errorMsg}</div>}

      {/* WAITING ROOM */}
      {room && room.status === 'WAITING' && (
        <div className="waiting-room-card">
          <div className="waiting-meta">
            <span>
              <strong>Mode:</strong> {room.gameType} • {room.gridSize}×{room.gridSize} • {room.difficulty}
            </span>
            <span>
              <strong>Timer:</strong>{' '}
              {room.timerEnabled && room.timerDurationSeconds
                ? `${Math.round(room.timerDurationSeconds / 60)} min authoritative countdown`
                : 'Unlimited time'}
            </span>
          </div>

          <h3>Waiting Room — Match starts once both players are Ready</h3>

          <div className="players-roster-grid">
            {[1, 2].map((slot) => {
              const p = room.players.find((pl) => pl.slot === slot);
              return (
                <div key={slot} className={`roster-card ${p ? 'occupied' : 'empty'}`}>
                  <span className="slot-badge">Player {slot}</span>
                  {p ? (
                    <>
                      <h4>
                        {p.name} {p.slot === session?.playerSlot ? '(You)' : ''}
                      </h4>
                      <div className="roster-badges">
                        <span className={`conn-badge ${p.connectionStatus.toLowerCase()}`}>
                          {p.connectionStatus}
                        </span>
                        <span className={`ready-badge ${p.ready ? 'ready' : 'not-ready'}`}>
                          {p.ready ? 'READY' : 'NOT READY'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="muted-text">Waiting for Player 2 to join with code {room.roomCode}...</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="waiting-actions">
            <button type="button" className="btn-primary" onClick={() => void handleToggleReady()}>
              <ShieldCheck size={16} /> {me?.ready ? 'Cancel Ready' : 'Mark Ready'}
            </button>
          </div>
        </div>
      )}

      {/* FINAL WINNER SCREEN */}
      {result && (
        <div className="final-result-card">
          <div className="winner-headline">
            <Trophy size={30} />
            <div>
              <h2>
                {result.outcome === 'DRAW'
                  ? 'Match Draw!'
                  : result.winnerName
                  ? `${result.winnerName} Wins!`
                  : 'Match Ended'}
              </h2>
              <p className="muted-text">
                Reason: {result.winReason.replace(/_/g, ' ')} • Duration:{' '}
                {(result.matchDurationMs / 1000).toFixed(1)}s
              </p>
            </div>
          </div>

          <div className="result-scoreboard">
            <div className="score-box">
              <strong>{result.player1Name}</strong>
              <span>
                {result.player1CorrectCells}/{result.totalCells} correct ({result.player1CompletionPct}%)
              </span>
              {result.player1CompletionTimeMs !== null && (
                <span>Completed in {(result.player1CompletionTimeMs / 1000).toFixed(2)}s</span>
              )}
            </div>
            <div className="score-box">
              <strong>{result.player2Name}</strong>
              <span>
                {result.player2CorrectCells}/{result.totalCells} correct ({result.player2CompletionPct}%)
              </span>
              {result.player2CompletionTimeMs !== null && (
                <span>Completed in {(result.player2CompletionTimeMs / 1000).toFixed(2)}s</span>
              )}
            </div>
          </div>

          <div className="result-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={me?.rematchRequested}
              onClick={() => void handleRequestRematch()}
            >
              <RefreshCw size={15} />
              {me?.rematchRequested ? 'Waiting for Opponent Rematch...' : 'Request Rematch'}
            </button>
            {result.solution && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowSolution((s) => !s)}
              >
                {showSolution ? 'Hide Official Solution' : 'Reveal Official Solution'}
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={() => void handleLeaveRoom()}>
              Return to Lobby
            </button>
          </div>

          {showSolution && result.solution && puzzle && (
            <div className="solution-preview">
              <h4>Official Server Solution</h4>
              <PuzzleGrid
                puzzle={puzzle}
                board={result.solution}
                selectedCell={null}
                errorCells={[]}
                disabled
                onSelectCell={() => {}}
                onChangeCell={() => {}}
              />
            </div>
          )}
        </div>
      )}

      {/* LIVE MATCH BOARD + OPPONENT PROGRESS (NO PRIVATE VALUES EXPOSED) */}
      {puzzle && (room?.status === 'IN_PROGRESS' || result) && (
        <div className="online-match-layout">
          <div className="board-card match-main-board">
            <div className="live-telemetry-row">
              <div className="telemetry-card mine">
                <div className="telemetry-head">
                  <strong>{me?.name ?? session?.playerName} (You)</strong>
                  <span>{yourProgress?.completionPercentage ?? 0}%</span>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${yourProgress?.completionPercentage ?? 0}%` }}
                  />
                </div>
                <small>
                  {yourProgress?.correctCells ?? 0}/{yourProgress?.totalCells ?? puzzle.gridSize ** 2}{' '}
                  correct • Errors: {yourProgress?.errorCount ?? 0}
                </small>
              </div>

              <div className="telemetry-card opponent">
                <div className="telemetry-head">
                  <strong>{opponentProgress?.name ?? opponent?.name ?? 'Opponent'}</strong>
                  <span className={`conn-badge ${(opponentProgress?.connectionStatus ?? opponent?.connectionStatus ?? 'ONLINE').toLowerCase()}`}>
                    {opponentProgress?.connectionStatus ?? opponent?.connectionStatus ?? 'ONLINE'}
                  </span>
                </div>
                <div className="progress-bar-track">
                  <div
                    className="progress-bar-fill opponent-fill"
                    style={{ width: `${opponentProgress?.completionPercentage ?? 0}%` }}
                  />
                </div>
                <small>
                  {opponentProgress?.correctCells ?? 0}/
                  {opponentProgress?.totalCells ?? puzzle.gridSize ** 2} correct (
                  {opponentProgress?.completionPercentage ?? 0}%) — Opponent answers hidden
                </small>
              </div>
            </div>

            <PuzzleGrid
              puzzle={puzzle}
              board={board}
              selectedCell={selectedCell}
              errorCells={errorCells}
              disabled={Boolean(result)}
              onSelectCell={setSelectedCell}
              onChangeCell={(r, c, v) => void handleCellChange(r, c, v)}
            />

            <div className="panel-actions">
              <button
                type="button"
                className="btn-secondary"
                disabled={Boolean(result) || undoStack.length === 0}
                onClick={() => void handleUndo()}
              >
                <Undo2 size={15} /> Undo
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={Boolean(result)}
                onClick={() => void handleHint()}
              >
                <Lightbulb size={15} /> Hint ({yourProgress?.hintsUsed ?? 0})
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={Boolean(result)}
                onClick={() => void handleSubmitSolution()}
              >
                <Send size={15} /> Validate &amp; Submit
              </button>
            </div>

            {feedbackMsg && (
              <div className={`validation-banner ${errorCells.length > 0 ? 'has-errors' : ''}`}>
                <CheckCircle2 size={16} />
                <span>{feedbackMsg}</span>
              </div>
            )}
          </div>

          <div className="match-side-3d">
            <TowerMap3D
              board={board}
              initialGrid={puzzle.initialGrid}
              gridSize={puzzle.gridSize}
              selectedCell={selectedCell}
              errorCells={errorCells}
              title="Your Independent 3D Building Map"
            />
          </div>
        </div>
      )}
    </div>
  );
};
