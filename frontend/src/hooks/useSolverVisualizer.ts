import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { solverApi } from '../services/solverApi';
import { solveBacktrackingWithTrace } from '../solvers/backtracking';
import { solveBranchBoundWithTrace } from '../solvers/branch-bound';
import {
  FALLBACK_BACKTRACKING_SOURCE,
  FALLBACK_BRANCH_BOUND_SOURCE,
} from '../solvers/solverJavaSources';
import {
  BacktrackingTraceResponse,
  BacktrackingTraceStep,
  BranchBoundTraceResponse,
  BranchBoundTraceStep,
  CellCoord,
  PuzzlePublicConfig,
  SolverComparisonResponse,
  SolverSourceResponse,
} from '../types/multiplayer';

export type SolverAlgorithm = 'BACKTRACKING' | 'BRANCH_BOUND';
export type PlaybackStatus = 'IDLE' | 'LOADING' | 'PLAYING' | 'PAUSED' | 'FINISHED' | 'ERROR';
export type SolverCellVisualState = 'TESTING' | 'ACCEPTED' | 'REJECTED' | 'MRV' | 'PRUNED';
export type ExecutionSource = 'backend' | 'local';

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

export interface StartSolverOptions {
  autoApply?: boolean;
  fromCurrentBoard?: boolean;
}

function boardsEqual(a?: number[][], b?: number[][]): boolean {
  if (!a || !b || a.length !== b.length) return false;
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a[r].length; c++) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

function cloneBoard(grid: number[][]): number[][] {
  return grid.map((r) => [...r]);
}

function hasAnyConflict(board: number[][]): boolean {
  const n = board.length;
  for (let i = 0; i < n; i++) {
    let rowMask = 0;
    let colMask = 0;
    for (let j = 0; j < n; j++) {
      const rv = board[i][j];
      if (rv > 0) {
        if ((rowMask & (1 << rv)) !== 0) return true;
        rowMask |= 1 << rv;
      }
      const cv = board[j][i];
      if (cv > 0) {
        if ((colMask & (1 << cv)) !== 0) return true;
        colMask |= 1 << cv;
      }
    }
  }
  return false;
}

export function useSolverVisualizer(
  puzzle: PuzzlePublicConfig,
  currentBoard?: number[][],
  onAutoApplySolution?: (solvedBoard: number[][], algo: SolverAlgorithm) => void
) {
  const [algorithm, setAlgorithm] = useState<SolverAlgorithm>('BACKTRACKING');
  const [status, setStatus] = useState<PlaybackStatus>('IDLE');
  const [speedMs, setSpeedMs] = useState<number>(220);
  const [showCandidates, setShowCandidates] = useState<boolean>(true);
  const [autoApply, setAutoApply] = useState<boolean>(false);
  const [stepIndex, setStepIndex] = useState<number>(-1);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [noticeMsg, setNoticeMsg] = useState<string>('');
  const [executionSource, setExecutionSource] = useState<ExecutionSource | null>(null);

  const [btTrace, setBtTrace] = useState<BacktrackingTraceResponse | null>(null);
  const [bnbTrace, setBnbTrace] = useState<BranchBoundTraceResponse | null>(null);
  const [btKey, setBtKey] = useState<string>('');
  const [bnbKey, setBnbKey] = useState<string>('');
  const [comparison, setComparison] = useState<SolverComparisonResponse | null>(null);
  const [comparing, setComparing] = useState<boolean>(false);
  const [sources, setSources] = useState<Partial<Record<SolverAlgorithm, SolverSourceResponse>>>({});

  useEffect(() => {
    if (sources[algorithm]) return;
    let cancelled = false;
    void solverApi
      .getSolverSource(algorithm)
      .then((res) => {
        if (cancelled) return;
        const usable =
          res && res.sections && res.sections.length > 0
            ? res
            : algorithm === 'BACKTRACKING'
            ? FALLBACK_BACKTRACKING_SOURCE
            : FALLBACK_BRANCH_BOUND_SOURCE;
        setSources((prev) => ({ ...prev, [algorithm]: usable }));
      })
      .catch(() => {
        if (cancelled) return;
        setSources((prev) => ({
          ...prev,
          [algorithm]:
            algorithm === 'BACKTRACKING'
              ? FALLBACK_BACKTRACKING_SOURCE
              : FALLBACK_BRANCH_BOUND_SOURCE,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [algorithm, sources]);

  const puzzleRef = useRef<PuzzlePublicConfig>(puzzle);
  const autoAppliedRef = useRef<boolean>(false);
  const onAutoApplyRef = useRef(onAutoApplySolution);
  onAutoApplyRef.current = onAutoApplySolution;

  // Reset cached backend traces when a new puzzle is generated
  useEffect(() => {
    puzzleRef.current = puzzle;
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
    setNoticeMsg('');
    setExecutionSource(null);
    setBtTrace(null);
    setBnbTrace(null);
    setBtKey('');
    setBnbKey('');
    setComparison(null);
    autoAppliedRef.current = false;
  }, [puzzle]);

  const activeStepsCount = useMemo(() => {
    if (algorithm === 'BACKTRACKING') return btTrace?.steps.length ?? 0;
    return bnbTrace?.traceSteps.length ?? 0;
  }, [algorithm, btTrace, bnbTrace]);

  const fetchOrFallbackBacktracking = useCallback(
    async (cfg: PuzzlePublicConfig): Promise<{ res: BacktrackingTraceResponse; source: ExecutionSource }> => {
      try {
        const res = await solverApi.solveBacktracking(cfg);
        const hasTreeIds =
          res.steps.length === 0 || typeof res.steps[0].nodeId === 'number';
        if (hasTreeIds) {
          return { res, source: 'backend' };
        }
      } catch {
        // fallback below
      }
      const res = solveBacktrackingWithTrace(cfg, 1500);
      return { res, source: 'local' };
    },
    []
  );

  const fetchOrFallbackBranchBound = useCallback(
    async (cfg: PuzzlePublicConfig): Promise<{ res: BranchBoundTraceResponse; source: ExecutionSource }> => {
      try {
        const res = await solverApi.solveBranchBound(cfg);
        const hasTreeIds =
          res.traceSteps.length === 0 || typeof res.traceSteps[0].nodeId === 'number';
        if (hasTreeIds) {
          return { res, source: 'backend' };
        }
      } catch {
        // fallback below
      }
      const res = solveBranchBoundWithTrace(cfg, 1500);
      return { res, source: 'local' };
    },
    []
  );

  const resolveInputConfig = useCallback(
    (fromCurrentBoard: boolean): { config: PuzzlePublicConfig; boardKey: string; notice: string } => {
      if (!fromCurrentBoard || !currentBoard || boardsEqual(currentBoard, puzzle.initialGrid)) {
        return { config: puzzle, boardKey: 'initial', notice: '' };
      }
      if (hasAnyConflict(currentBoard)) {
        return {
          config: puzzle,
          boardKey: 'initial',
          notice: 'Your current board has a duplicate conflict — animating from the puzzle clues instead.',
        };
      }
      return {
        config: { ...puzzle, initialGrid: cloneBoard(currentBoard) },
        boardKey: JSON.stringify(currentBoard),
        notice: 'Animating solver from your current board state.',
      };
    },
    [puzzle, currentBoard]
  );

  const ensureTraceLoaded = useCallback(
    async (algo: SolverAlgorithm, fromCurrentBoard = true): Promise<number> => {
      const resolved = resolveInputConfig(fromCurrentBoard);
      if (algo === 'BACKTRACKING' && btTrace && btKey === resolved.boardKey) {
        if (resolved.notice) setNoticeMsg(resolved.notice);
        return btTrace.steps.length;
      }
      if (algo === 'BRANCH_BOUND' && bnbTrace && bnbKey === resolved.boardKey) {
        if (resolved.notice) setNoticeMsg(resolved.notice);
        return bnbTrace.traceSteps.length;
      }

      setStatus('LOADING');
      setErrorMsg('');
      setNoticeMsg(resolved.notice);

      try {
        if (algo === 'BACKTRACKING') {
          let { res, source } = await fetchOrFallbackBacktracking(resolved.config);
          let usedKey = resolved.boardKey;
          if (!res.solved && resolved.boardKey !== 'initial') {
            setNoticeMsg(
              'Your current entries lead to a dead end — animating from the puzzle starting clues instead.'
            );
            const fallback = await fetchOrFallbackBacktracking(puzzle);
            res = fallback.res;
            source = fallback.source;
            usedKey = 'initial';
          }
          if (puzzleRef.current !== puzzle) return 0;
          setExecutionSource(source);
          setBtTrace(res);
          setBtKey(usedKey);
          if (!res.solved) {
            setErrorMsg('Backtracking did not find a solution for this configuration.');
          }
          return res.steps.length;
        } else {
          let { res, source } = await fetchOrFallbackBranchBound(resolved.config);
          let usedKey = resolved.boardKey;
          if (!res.solved && resolved.boardKey !== 'initial') {
            setNoticeMsg(
              'Your current entries lead to a dead end — animating from the puzzle starting clues instead.'
            );
            const fallback = await fetchOrFallbackBranchBound(puzzle);
            res = fallback.res;
            source = fallback.source;
            usedKey = 'initial';
          }
          if (puzzleRef.current !== puzzle) return 0;
          setExecutionSource(source);
          setBnbTrace(res);
          setBnbKey(usedKey);
          if (!res.solved) {
            setErrorMsg('Branch-and-Bound did not find a solution for this configuration.');
          }
          return res.traceSteps.length;
        }
      } catch (err) {
        setStatus('ERROR');
        setErrorMsg(err instanceof Error ? err.message : 'Failed to execute solver.');
        return 0;
      }
    },
    [
      puzzle,
      btTrace,
      bnbTrace,
      btKey,
      bnbKey,
      resolveInputConfig,
      fetchOrFallbackBacktracking,
      fetchOrFallbackBranchBound,
    ]
  );

  const commitSolutionIfReady = useCallback(
    (algo: SolverAlgorithm, shouldApply: boolean) => {
      if (!shouldApply || autoAppliedRef.current) return;
      const finalBoard = algo === 'BACKTRACKING' ? btTrace?.board : bnbTrace?.board;
      if (finalBoard && onAutoApplyRef.current) {
        autoAppliedRef.current = true;
        onAutoApplyRef.current(cloneBoard(finalBoard), algo);
        setStatus('IDLE');
        setStepIndex(-1);
      }
    },
    [btTrace, bnbTrace]
  );

  const start = useCallback(
    async (overrideAlgo?: SolverAlgorithm, options?: StartSolverOptions) => {
      const targetAlgo = overrideAlgo ?? algorithm;
      const nextAutoApply = options?.autoApply ?? autoApply;
      const fromCurrent = options?.fromCurrentBoard ?? true;

      autoAppliedRef.current = false;
      if (overrideAlgo && overrideAlgo !== algorithm) {
        setAlgorithm(overrideAlgo);
      }
      if (options?.autoApply !== undefined) {
        setAutoApply(options.autoApply);
      }

      const total = await ensureTraceLoaded(targetAlgo, fromCurrent);
      if (total <= 0) {
        setStatus((prev) => (prev === 'ERROR' ? 'ERROR' : 'FINISHED'));
        return;
      }
      setStepIndex(0);
      setStatus('PLAYING');
      if (total === 1 && nextAutoApply) {
        // single-step board will commit on completion tick
      }
    },
    [algorithm, autoApply, ensureTraceLoaded]
  );

  const pause = useCallback(() => {
    setStatus((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev));
  }, []);

  const resume = useCallback(() => {
    if (activeStepsCount === 0) return;
    autoAppliedRef.current = false;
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
    const total = await ensureTraceLoaded(algorithm, true);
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

  const finishNow = useCallback(() => {
    if (activeStepsCount <= 0) return;
    if (autoApply) {
      commitSolutionIfReady(algorithm, true);
    } else {
      setStepIndex(activeStepsCount - 1);
      setStatus('FINISHED');
    }
  }, [activeStepsCount, autoApply, algorithm, commitSolutionIfReady]);

  const applyCurrentSolution = useCallback(() => {
    const finalBoard = algorithm === 'BACKTRACKING' ? btTrace?.board : bnbTrace?.board;
    if (finalBoard && onAutoApplyRef.current) {
      autoAppliedRef.current = true;
      onAutoApplyRef.current(cloneBoard(finalBoard), algorithm);
      setStatus('IDLE');
      setStepIndex(-1);
    }
  }, [algorithm, btTrace, bnbTrace]);

  const reset = useCallback(() => {
    autoAppliedRef.current = false;
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
    setNoticeMsg('');
  }, []);

  const selectAlgorithm = useCallback((nextAlgo: SolverAlgorithm) => {
    autoAppliedRef.current = false;
    setAlgorithm(nextAlgo);
    setStatus('IDLE');
    setStepIndex(-1);
    setErrorMsg('');
    setNoticeMsg('');
  }, []);

  const runComparison = useCallback(async () => {
    if (comparison) return;
    setComparing(true);
    setErrorMsg('');
    try {
      const res = await solverApi.compareSolvers(puzzle);
      if (puzzleRef.current !== puzzle) return;
      setExecutionSource('backend');
      setComparison(res);
      setBtTrace(res.backtracking);
      setBnbTrace(res.branchBound);
      setBtKey('initial');
      setBnbKey('initial');
    } catch {
      const bt = solveBacktrackingWithTrace(puzzle, 1500);
      const bnb = solveBranchBoundWithTrace(puzzle, 1500);
      if (puzzleRef.current !== puzzle) return;
      setExecutionSource('local');
      const localComp: SolverComparisonResponse = { backtracking: bt, branchBound: bnb };
      setComparison(localComp);
      setBtTrace(bt);
      setBnbTrace(bnb);
      setBtKey('initial');
      setBnbKey('initial');
    } finally {
      setComparing(false);
    }
  }, [puzzle, comparison]);

  // Playback interval timer driven strictly by recorded steps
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

  // Auto-apply solved board once animation reaches FINISHED
  useEffect(() => {
    if (status === 'FINISHED' && autoApply) {
      const t = window.setTimeout(() => {
        commitSolutionIfReady(algorithm, true);
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [status, autoApply, algorithm, commitSolutionIfReady]);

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

  const hasSolvedBoard = Boolean(
    algorithm === 'BACKTRACKING' ? btTrace?.board : bnbTrace?.board
  );

  const activeSteps: (BacktrackingTraceStep | BranchBoundTraceStep)[] = useMemo(() => {
    if (algorithm === 'BACKTRACKING') return btTrace?.steps ?? [];
    return bnbTrace?.traceSteps ?? [];
  }, [algorithm, btTrace, bnbTrace]);

  const currentStepMeta = useMemo(() => {
    if (stepIndex < 0 || !activeSteps[stepIndex]) return null;
    const s = activeSteps[stepIndex];
    return {
      eventType: s.eventType ?? s.action,
      methodName: s.methodName,
      lineNumber: s.lineNumber,
      nodeId: s.nodeId ?? null,
      parentNodeId: s.parentNodeId ?? null,
      depth: s.depth ?? 0,
      branchStatus: s.branchStatus,
    };
  }, [activeSteps, stepIndex]);

  const activeSource: SolverSourceResponse =
    sources[algorithm] ??
    (algorithm === 'BACKTRACKING'
      ? FALLBACK_BACKTRACKING_SOURCE
      : FALLBACK_BRANCH_BOUND_SOURCE);

  return {
    algorithm,
    status,
    speedMs,
    showCandidates,
    autoApply,
    errorMsg,
    noticeMsg,
    executionSource,
    btTrace,
    bnbTrace,
    comparison,
    comparing,
    visualSnapshot,
    hasSolvedBoard,
    activeSteps,
    currentStepMeta,
    activeSource,
    setSpeedMs,
    setShowCandidates,
    setAutoApply,
    selectAlgorithm,
    start,
    pause,
    resume,
    nextStep,
    prevStep,
    finishNow,
    applyCurrentSolution,
    reset,
    runComparison,
  };
}
