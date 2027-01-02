import {
  BacktrackingTraceResponse,
  BranchBoundTraceResponse,
  PuzzlePublicConfig,
  SolverComparisonResponse,
  SolverSourceResponse,
} from '../types/multiplayer';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const IS_FILE_PROTOCOL =
  typeof window !== 'undefined' && window.location.protocol === 'file:';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE && IS_FILE_PROTOCOL) {
    throw new Error('Offline desktop mode: using built-in local solver.');
  }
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
  return (await res.json()) as T;
}

export const solverApi = {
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

  getSolverSource(algorithm: 'BACKTRACKING' | 'BRANCH_BOUND'): Promise<SolverSourceResponse> {
    return requestJson<SolverSourceResponse>(`/api/solvers/source/${algorithm}`);
  },
};
