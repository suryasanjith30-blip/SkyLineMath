import {
  BacktrackingTraceResponse,
  BranchBoundTraceResponse,
  CreateRoomPayload,
  MatchResultDto,
  MoveFeedbackPayload,
  PrivateBoardSyncPayload,
  PuzzlePublicConfig,
  RoomJoinedResponse,
  RoomSnapshotDto,
  SolverComparisonResponse,
} from '../types/multiplayer';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.message) message = body.message;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export const multiplayerApi = {
  createRoom(payload: CreateRoomPayload): Promise<RoomJoinedResponse> {
    return requestJson<RoomJoinedResponse>('/api/multiplayer/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  joinRoom(roomCode: string, playerName: string): Promise<RoomJoinedResponse> {
    return requestJson<RoomJoinedResponse>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/join`, {
      method: 'POST',
      body: JSON.stringify({ playerName }),
    });
  },

  getRoomSnapshot(roomCode: string): Promise<RoomSnapshotDto> {
    return requestJson<RoomSnapshotDto>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}`);
  },

  reconnectAndSync(roomCode: string, playerToken: string): Promise<PrivateBoardSyncPayload> {
    return requestJson<PrivateBoardSyncPayload>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/reconnect`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
    });
  },

  setReady(roomCode: string, playerToken: string, ready: boolean): Promise<RoomSnapshotDto> {
    return requestJson<RoomSnapshotDto>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/ready`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ ready }),
    });
  },

  submitMove(
    roomCode: string,
    playerToken: string,
    row: number,
    col: number,
    value: number
  ): Promise<MoveFeedbackPayload> {
    return requestJson<MoveFeedbackPayload>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/moves`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ row, col, value }),
    });
  },

  submitFullBoard(roomCode: string, playerToken: string, board: number[][]): Promise<MoveFeedbackPayload> {
    return requestJson<MoveFeedbackPayload>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/submit`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ board }),
    });
  },

  requestHint(roomCode: string, playerToken: string, row?: number, col?: number): Promise<MoveFeedbackPayload> {
    return requestJson<MoveFeedbackPayload>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/hint`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ row: row ?? null, col: col ?? null }),
    });
  },

  leaveRoom(roomCode: string, playerToken: string): Promise<void> {
    return requestJson<void>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/leave`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
    });
  },

  requestRematch(roomCode: string, playerToken: string): Promise<RoomSnapshotDto> {
    return requestJson<RoomSnapshotDto>(`/api/multiplayer/rooms/${encodeURIComponent(roomCode)}/rematch`, {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
    });
  },

  fetchRematchCredentials(oldRoomCode: string, oldPlayerToken: string): Promise<RoomJoinedResponse> {
    return requestJson<RoomJoinedResponse>(`/api/multiplayer/rooms/${encodeURIComponent(oldRoomCode)}/rematch`, {
      method: 'GET',
      headers: { 'X-Player-Token': oldPlayerToken },
    });
  },

  getMatchHistory(limit = 20): Promise<MatchResultDto[]> {
    return requestJson<MatchResultDto[]>(`/api/multiplayer/history?limit=${limit}`);
  },

  solveBacktracking(puzzle: PuzzlePublicConfig, maxTraceSteps = 1500): Promise<BacktrackingTraceResponse> {
    return requestJson<BacktrackingTraceResponse>('/api/solvers/backtracking', {
      method: 'POST',
      body: JSON.stringify({ puzzle, maxTraceSteps }),
    });
  },

  solveBranchBound(puzzle: PuzzlePublicConfig, maxTraceSteps = 1500): Promise<BranchBoundTraceResponse> {
    return requestJson<BranchBoundTraceResponse>('/api/solvers/branch-bound', {
      method: 'POST',
      body: JSON.stringify({ puzzle, maxTraceSteps }),
    });
  },

  compareSolvers(puzzle: PuzzlePublicConfig, maxTraceSteps = 1500): Promise<SolverComparisonResponse> {
    return requestJson<SolverComparisonResponse>('/api/solvers/compare', {
      method: 'POST',
      body: JSON.stringify({ puzzle, maxTraceSteps }),
    });
  },
};
