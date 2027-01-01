export type GameType = 'KEEN' | 'TOWERS' | 'COMBINED';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type CageOperation = 'ADD' | 'SUB' | 'MUL' | 'DIV' | 'NONE';

export type PlayMode = 'SINGLE' | 'VS_AI' | 'LOCAL_MULTIPLAYER';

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

export interface TimerConfig {
  timerEnabled: boolean;
  durationMinutes: number | null;
}

export type BranchStatus =
  | 'UNEXPLORED'
  | 'EXPLORING'
  | 'VALID_CANDIDATE'
  | 'REJECTED'
  | 'PRUNED'
  | 'BACKTRACKED'
  | 'SOLUTION_PATH';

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
  eventType?: string;
  methodName?: string;
  lineNumber?: number;
  nodeId?: number | null;
  parentNodeId?: number | null;
  depth?: number;
  branchStatus?: BranchStatus | string;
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
  | 'BACKTRACK'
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
  eventType?: string;
  methodName?: string;
  lineNumber?: number;
  nodeId?: number | null;
  parentNodeId?: number | null;
  depth?: number;
  branchStatus?: BranchStatus | string;
  currentDomain?: number[];
  previousDomain?: number[];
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

export interface SolverSourceLine {
  lineNumber: number;
  text: string;
}

export interface SolverMethodSection {
  methodName: string;
  startLine: number;
  endLine: number;
  lines: SolverSourceLine[];
}

export interface SolverSourceResponse {
  algorithm: string;
  className: string;
  sections: SolverMethodSection[];
}
