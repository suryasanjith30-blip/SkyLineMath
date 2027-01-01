export type GameType = 'KEEN' | 'TOWERS' | 'COMBINED';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type RoomStatus = 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
export type MatchStatus = 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED';
export type ConnectionStatus = 'ONLINE' | 'DISCONNECTED' | 'LEFT';
export type MatchOutcome = 'PLAYER_1_WIN' | 'PLAYER_2_WIN' | 'DRAW' | 'CANCELLED';
export type WinReason =
  | 'FIRST_COMPLETION'
  | 'TIME_EXPIRED_MORE_CELLS'
  | 'TIME_EXPIRED_TIE'
  | 'OPPONENT_LEFT'
  | 'DISCONNECT_TIMEOUT'
  | 'CANCELLED';
export type CageOperation = 'ADD' | 'SUB' | 'MUL' | 'DIV' | 'NONE';

export type PlayMode = 'SINGLE' | 'VS_AI' | 'LOCAL_MULTIPLAYER' | 'ONLINE_MULTIPLAYER';

export interface CellCoord {
  row: number;
  col: number;
}

export interface CageDto {
  id: number;
  cells: CellCoord[];
  operation: CageOperation;
  target: number;
}

export interface TowerCluesDto {
  top: number[];
  bottom: number[];
  left: number[];
  right: number[];
}

export interface PuzzlePublicConfig {
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  initialGrid: number[][];
  cages: CageDto[];
  towerClues: TowerCluesDto | null;
}

export interface PlayerPublicDto {
  slot: number;
  name: string;
  host: boolean;
  ready: boolean;
  connectionStatus: ConnectionStatus;
  rematchRequested: boolean;
}

export interface RoomSnapshotDto {
  roomCode: string;
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  status: RoomStatus;
  timerEnabled: boolean;
  timerDurationSeconds: number | null;
  expiresAtEpochMs: number;
  players: PlayerPublicDto[];
  rematchRoomCode: string | null;
}

export interface RoomJoinedResponse {
  roomCode: string;
  playerSlot: number;
  playerToken: string;
  playerName: string;
  room: RoomSnapshotDto;
}

export interface PlayerProgressPublicDto {
  slot: number;
  name: string;
  connectionStatus: ConnectionStatus;
  filledCells: number;
  correctCells: number;
  totalCells: number;
  completionPercentage: number;
  errorCount: number;
  hintsUsed: number;
  completed: boolean;
  completionTimeMs: number | null;
}

export interface TimerSyncPayload {
  timerEnabled: boolean;
  durationSeconds: number | null;
  startedAtEpochMs: number;
  expiresAtEpochMs: number | null;
  serverNowEpochMs: number;
  remainingSeconds: number | null;
  elapsedSeconds: number;
}

export interface MatchStartPayload {
  matchId: number;
  roomCode: string;
  puzzle: PuzzlePublicConfig;
  timer: TimerSyncPayload;
  players: PlayerProgressPublicDto[];
}

export interface MoveFeedbackPayload {
  accepted: boolean;
  row: number;
  col: number;
  value: number;
  board: number[][];
  errorCells: CellCoord[];
  yourProgress: PlayerProgressPublicDto;
  message: string;
}

export interface MatchResultDto {
  matchId: number;
  roomCode: string;
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  timerEnabled: boolean;
  timerDurationSeconds: number | null;
  outcome: MatchOutcome;
  winReason: WinReason;
  winnerSlot: number | null;
  winnerName: string | null;
  player1Name: string;
  player1CorrectCells: number;
  player1CompletionPct: number;
  player1CompletionTimeMs: number | null;
  player2Name: string;
  player2CorrectCells: number;
  player2CompletionPct: number;
  player2CompletionTimeMs: number | null;
  totalCells: number;
  matchDurationMs: number;
  solution: number[][] | null;
  createdAtEpochMs: number;
}

export interface PrivateBoardSyncPayload {
  matchId: number | null;
  roomCode: string;
  yourSlot: number;
  room: RoomSnapshotDto;
  puzzle: PuzzlePublicConfig | null;
  yourBoard: number[][] | null;
  errorCells: CellCoord[];
  yourProgress: PlayerProgressPublicDto | null;
  opponentProgress: PlayerProgressPublicDto | null;
  timer: TimerSyncPayload | null;
  result: MatchResultDto | null;
}

export interface MatchEventPayload<T = unknown> {
  eventType:
    | 'PLAYER_JOINED'
    | 'PLAYER_READY_CHANGED'
    | 'MATCH_STARTED'
    | 'PROGRESS_UPDATED'
    | 'TIMER_SYNC'
    | 'PLAYER_DISCONNECTED'
    | 'PLAYER_RECONNECTED'
    | 'PLAYER_LEFT'
    | 'ROOM_CANCELLED'
    | 'ROOM_EXPIRED'
    | 'MATCH_FINISHED'
    | 'REMATCH_REQUESTED'
    | 'REMATCH_CREATED';
  roomCode: string;
  serverNowEpochMs: number;
  payload: T;
}

export interface TimerConfig {
  timerEnabled: boolean;
  durationMinutes: number | null;
}

export interface CreateRoomPayload {
  playerName: string;
  gameType: GameType;
  gridSize: number;
  difficulty: Difficulty;
  timerEnabled: boolean;
  timerDurationMinutes: number | null;
}

export type BacktrackingTraceAction =
  | 'TEST_CANDIDATE'
  | 'PLACE_ACCEPTED'
  | 'REJECT_CONSTRAINT'
  | 'BACKTRACK_REMOVE'
  | 'SOLUTION_FOUND';

export interface BacktrackingTraceStep {
  stepIndex: number;
  action: BacktrackingTraceAction;
  row: number;
  col: number;
  value: number;
  reason: string;
  boardSnapshot: number[][];
}

export interface BacktrackingTraceResponse {
  solved: boolean;
  board: number[][] | null;
  nodesVisited: number;
  elapsedMs: number;
  traceTruncated: boolean;
  steps: BacktrackingTraceStep[];
}

export type BranchBoundTraceAction =
  | 'DOMAIN_REDUCTION'
  | 'MRV_SELECT'
  | 'BRANCH_ASSIGN'
  | 'PRUNE_BOUND'
  | 'SOLUTION_FOUND';

export type BoundSource =
  | 'LATIN_ROW_COL'
  | 'CAGE_BOUND'
  | 'TOWER_BOUND'
  | 'NAKED_SINGLE'
  | 'MRV_BRANCH';

export interface EliminatedCandidateDto {
  row: number;
  col: number;
  values: number[];
  source: BoundSource;
}

export interface BranchBoundPlacementStep {
  row: number;
  col: number;
  value: number;
}

export interface BranchBoundTraceStep {
  stepIndex: number;
  action: BranchBoundTraceAction;
  row: number;
  col: number;
  value: number;
  source: BoundSource;
  eliminated: EliminatedCandidateDto[];
  reason: string;
  boardSnapshot: number[][];
  domainsSnapshot: number[][];
}

export interface BranchBoundTraceResponse {
  solved: boolean;
  board: number[][] | null;
  solutionPath: BranchBoundPlacementStep[];
  nodesExplored: number;
  prunedBranches: number;
  elapsedMs: number;
  traceTruncated: boolean;
  traceSteps: BranchBoundTraceStep[];
}

export interface SolverComparisonResponse {
  backtracking: BacktrackingTraceResponse;
  branchBound: BranchBoundTraceResponse;
}
