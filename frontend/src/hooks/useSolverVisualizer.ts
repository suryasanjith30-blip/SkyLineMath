import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { multiplayerApi } from '../services/multiplayerApi';
import {
  BacktrackingTraceResponse,
  BacktrackingTraceStep,
  BranchBoundTraceResponse,
  BranchBoundTraceStep,
  CellCoord,
  PuzzlePublicConfig,
  SolverComparisonResponse,
} from '../types/multiplayer';

export type SolverAlgorithm = 'BACKTRACKING' | 'BRANCH_BOUND';
export type PlaybackStatus = 'IDLE' | 'LOADING' | 'PLAYING' | 'PAUSED' | 'FINISHED' | 'ERROR';
export type SolverCellVisualState = 'TESTING' | 'ACCEPTED' | 'REJECTED' | 'MRV' | 'PRUNED';

export interface SolverVisualSnapshot {
  isActive: boolean;
  displayBoard: number[][] | null;
  selectedCell: CellCoord | null;
  cellStates: Map<string, SolverCellVisualState>;
  candidateMasks: number[][] | null;
  eliminatedCandidates: Map<string, number[]>;
  stepIndex: number;
  totalSteps: number;
  stepReason: string;
  stepAction: string | null;
  stepSource: string | null;
  traceTruncated: boolean;
}

export function useSolverVisualizer(puzzle: PuzzlePublicConfig) {
  const [algorithm, setAlgorithm] = useState<SolverAlgorithm>('BRANCH_BOUND');
  const [status, setStatus] = useState<PlaybackStatus>('IDLE');
  const [speedMs, setSpeedMs] = useState<number>(350);
  const [showCandidates, setShowCandidates] = useState<boolean>(true);
  const [stepIndex, setStepIndex] = useState<number>(-1);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [btTrace, setBtTrace] = useState<BacktrackingTraceResponse | null>(null);
  const [bnbTrace, setBnbTrace] = useState<BranchBoundTraceResponse | null>(null);
  const [comparison, setComparison] = useState<SolverComparisonResponse | null>(null);
  const [comparing, setComparing] = useState<boolean>(false);

  const puzzleRef = useRef<PuzzlePublicConfig>(puzzle);

  // Reset cached backend traces when a new puzzle is generated
  useEffect(() => {
    puzzleRef.current = puzzle;
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
    setBtTrace(null);
    setBnbTrace(null);
    setComparison(null);
  }, [puzzle]);

  const activeStepsCount = useMemo(() => {
    if (algorithm === 'BACKTRACKING') return btTrace?.steps.length ?? 0;
    return bnbTrace?.traceSteps.length ?? 0;
  }, [algorithm, btTrace, bnbTrace]);

  const ensureTraceLoaded = useCallback(
    async (algo: SolverAlgorithm): Promise<number> => {
      if (algo === 'BACKTRACKING' && btTrace) {
        return btTrace.steps.length;
      }
      if (algo === 'BRANCH_BOUND' && bnbTrace) {
        return bnbTrace.traceSteps.length;
      }

      setStatus('LOADING');
      setErrorMsg('');
      try {
        if (algo === 'BACKTRACKING') {
          const res = await multiplayerApi.solveBacktracking(puzzle);
          if (puzzleRef.current !== puzzle) return 0;
          setBtTrace(res);
          if (!res.solved) {
            setErrorMsg('Backtracking did not find a solution for this configuration.');
          }
          return res.steps.length;
        } else {
          const res = await multiplayerApi.solveBranchBound(puzzle);
          if (puzzleRef.current !== puzzle) return 0;
          setBnbTrace(res);
          if (!res.solved) {
            setErrorMsg('Branch-and-Bound did not find a solution for this configuration.');
          }
          return res.traceSteps.length;
        }
      } catch (err) {
        setStatus('ERROR');
        setErrorMsg(err instanceof Error ? err.message : 'Failed to execute backend solver.');
        return 0;
      }
    },
    [puzzle, btTrace, bnbTrace]
  );

  const start = useCallback(
    async (overrideAlgo?: SolverAlgorithm) => {
      const targetAlgo = overrideAlgo ?? algorithm;
      if (overrideAlgo && overrideAlgo !== algorithm) {
        setAlgorithm(overrideAlgo);
      }
      const total = await ensureTraceLoaded(targetAlgo);
      if (total <= 0) {
        setStatus((prev) => (prev === 'ERROR' ? 'ERROR' : 'FINISHED'));
        return;
      }
      setStepIndex(0);
      setStatus('PLAYING');
    },
    [algorithm, ensureTraceLoaded]
  );

  const pause = useCallback(() => {
    setStatus((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev));
  }, []);

  const resume = useCallback(() => {
    if (activeStepsCount === 0) return;
    setStatus((prev) => {
      if (prev === 'PAUSED') return 'PLAYING';
      if (prev === 'FINISHED') {
        setStepIndex(0);
        return 'PLAYING';
      }
      return prev;
    });
  }, [activeStepsCount]);

  const nextStep = useCallback(async () => {
    const total = await ensureTraceLoaded(algorithm);
    if (total <= 0) return;
    setStepIndex((prev) => {
      const next = prev < 0 ? 0 : Math.min(total - 1, prev + 1);
      setStatus(next >= total - 1 ? 'FINISHED' : 'PAUSED');
      return next;
    });
  }, [algorithm, ensureTraceLoaded]);

  const prevStep = useCallback(() => {
    if (activeStepsCount <= 0) return;
    setStepIndex((prev) => {
      const next = Math.max(0, prev - 1);
      setStatus('PAUSED');
      return next;
    });
  }, [activeStepsCount]);

  const reset = useCallback(() => {
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
  }, []);

  const selectAlgorithm = useCallback((nextAlgo: SolverAlgorithm) => {
    setAlgorithm(nextAlgo);
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
  }, []);

  const runComparison = useCallback(async () => {
    if (comparison) return;
    setComparing(true);
    setErrorMsg('');
    try {
      const res = await multiplayerApi.compareSolvers(puzzle);
      if (puzzleRef.current !== puzzle) return;
      setComparison(res);
      setBtTrace(res.backtracking);
      setBnbTrace(res.branchBound);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to compare backend solvers.');
    } finally {
      setComparing(false);
    }
  }, [puzzle, comparison]);

  // Playback interval timer driven strictly by recorded backend steps
  useEffect(() => {
    if (status !== 'PLAYING' || activeStepsCount <= 0) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev + 1 >= activeStepsCount) {
          setStatus('FINISHED');
          return activeStepsCount - 1;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [status, speedMs, activeStepsCount]);

  const visualSnapshot: SolverVisualSnapshot = useMemo(() => {
    const empty: SolverVisualSnapshot = {
      isActive: false,
      displayBoard: null,
      selectedCell: null,
      cellStates: new Map(),
      candidateMasks: null,
      eliminatedCandidates: new Map(),
      stepIndex: -1,
      totalSteps: activeStepsCount,
      stepReason: '',
      stepAction: null,
      stepSource: null,
      traceTruncated: false,
    };

    if (stepIndex < 0 || status === 'IDLE') {
      return empty;
    }

    if (algorithm === 'BACKTRACKING' && btTrace && btTrace.steps[stepIndex]) {
      const step: BacktrackingTraceStep = btTrace.steps[stepIndex];
      const cellStates = new Map<string, SolverCellVisualState>();
      if (step.row >= 0 && step.col >= 0) {
        const key = `${step.row},${step.col}`;
        if (step.action === 'TEST_CANDIDATE') cellStates.set(key, 'TESTING');
        else if (step.action === 'PLACE_ACCEPTED') cellStates.set(key, 'ACCEPTED');
        else if (step.action === 'REJECT_CONSTRAINT' || step.action === 'BACKTRACK_REMOVE') {
          cellStates.set(key, 'REJECTED');
        }
      }
      return {
        isActive: true,
        displayBoard: step.boardSnapshot,
        selectedCell: step.row >= 0 && step.col >= 0 ? { row: step.row, col: step.col } : null,
        cellStates,
        candidateMasks: null,
        eliminatedCandidates: new Map(),
        stepIndex,
        totalSteps: btTrace.steps.length,
        stepReason: step.reason,
        stepAction: step.action,
        stepSource: 'ROW_MAJOR_BACKTRACKING',
        traceTruncated: btTrace.traceTruncated,
      };
    }

    if (algorithm === 'BRANCH_BOUND' && bnbTrace && bnbTrace.traceSteps[stepIndex]) {
      const step: BranchBoundTraceStep = bnbTrace.traceSteps[stepIndex];
      const cellStates = new Map<string, SolverCellVisualState>();
      const eliminatedMap = new Map<string, number[]>();

      if (step.row >= 0 && step.col >= 0) {
        const key = `${step.row},${step.col}`;
        if (step.action === 'MRV_SELECT') cellStates.set(key, 'MRV');
        else if (step.action === 'BRANCH_ASSIGN') cellStates.set(key, 'TESTING');
        else if (step.action === 'PRUNE_BOUND') cellStates.set(key, 'PRUNED');
        else if (step.action === 'DOMAIN_REDUCTION') cellStates.set(key, 'ACCEPTED');
      }

      for (const elim of step.eliminated ?? []) {
        const k = `${elim.row},${elim.col}`;
        const existing = eliminatedMap.get(k) ?? [];
        eliminatedMap.set(k, Array.from(new Set([...existing, ...elim.values])));
        if (!cellStates.has(k)) {
          cellStates.set(k, step.action === 'PRUNE_BOUND' ? 'PRUNED' : 'REJECTED');
        }
      }

      return {
        isActive: true,
        displayBoard: step.boardSnapshot,
        selectedCell: step.row >= 0 && step.col >= 0 ? { row: step.row, col: step.col } : null,
        cellStates,
        candidateMasks: showCandidates ? step.domainsSnapshot : null,
        eliminatedCandidates: eliminatedMap,
        stepIndex,
        totalSteps: bnbTrace.traceSteps.length,
        stepReason: step.reason,
        stepAction: step.action,
        stepSource: step.source,
        traceTruncated: bnbTrace.traceTruncated,
      };
    }

    return empty;
  }, [stepIndex, status, algorithm, btTrace, bnbTrace, activeStepsCount, showCandidates]);

  return {
    algorithm,
    status,
    speedMs,
    showCandidates,
    errorMsg,
    btTrace,
    bnbTrace,
    comparison,
    comparing,
    visualSnapshot,
    setSpeedMs,
    setShowCandidates,
    selectAlgorithm,
    start,
    pause,
    resume,
    nextStep,
    prevStep,
    reset,
    runComparison,
  };
}
