import React from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ExecutionSource,
  PlaybackStatus,
  SolverAlgorithm,
  SolverVisualSnapshot,
} from '../hooks/useSolverVisualizer';
import {
  BacktrackingTraceResponse,
  BacktrackingTraceStep,
  BranchBoundTraceResponse,
  BranchBoundTraceStep,
  SolverComparisonResponse,
  SolverSourceResponse,
} from '../types/multiplayer';
import { JavaCodeViewer } from './JavaCodeViewer';
import { SearchTreeVisualizer } from './SearchTreeVisualizer';

interface StepMetaSummary {
  eventType?: string;
  methodName?: string;
  lineNumber?: number;
  nodeId: number | null;
  parentNodeId: number | null;
  depth: number;
  branchStatus?: string;
}

interface SolverVisualizerPanelProps {
  algorithm: SolverAlgorithm;
  status: PlaybackStatus;
  speedMs: number;
  showCandidates: boolean;
  autoApply: boolean;
  errorMsg: string;
  noticeMsg: string;
  executionSource: ExecutionSource | null;
  btTrace: BacktrackingTraceResponse | null;
  bnbTrace: BranchBoundTraceResponse | null;
  comparison: SolverComparisonResponse | null;
  comparing: boolean;
  visualSnapshot: SolverVisualSnapshot;
  hasSolvedBoard: boolean;
  activeSteps: (BacktrackingTraceStep | BranchBoundTraceStep)[];
  currentStepMeta: StepMetaSummary | null;
  activeSource: SolverSourceResponse;
  onSelectAlgorithm: (algo: SolverAlgorithm) => void;
  onSetSpeedMs: (ms: number) => void;
  onToggleCandidates: (show: boolean) => void;
  onToggleAutoApply: (autoApply: boolean) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onNextStep: () => void;
  onPrevStep: () => void;
  onFinishNow: () => void;
  onApplySolution: () => void;
  onReset: () => void;
  onCompare: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  ROOT_INIT: 'Root Created',
  ROOT_CREATED: 'Root Created',
  CELL_SELECTED: 'Cell Selected',
  CANDIDATE_TRIED: 'Candidate Tried',
  TEST_CANDIDATE: 'Candidate Test',
  VALUE_PLACED: 'Placed',
  VALUE_ASSIGNED: 'Unit Forced',
  PLACE_ACCEPTED: 'Placed',
  CONSTRAINT_CHECKED: 'Constraint Rejected',
  REJECT_CONSTRAINT: 'Constraint Rejected',
  BACKTRACK_REMOVE: 'Backtrack',
  BACKTRACK: 'Backtrack',
  DOMAIN_REDUCTION: 'Domain Reduction',
  DOMAIN_REDUCED: 'Domain Reduction',
  CANDIDATE_ELIMINATED: 'Candidate Eliminated',
  MRV_SELECT: 'MRV Selected',
  MRV_SELECTED: 'MRV Selected',
  BRANCH_ASSIGN: 'Branch Created',
  BRANCH_CREATED: 'Branch Created',
  PRUNE_BOUND: 'Pruned Branch',
  BRANCH_PRUNED: 'Pruned Branch',
  SOLUTION_FOUND: 'Solution Found',
};

export const SolverVisualizerPanel: React.FC<SolverVisualizerPanelProps> = ({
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
  onSelectAlgorithm,
  onSetSpeedMs,
  onToggleCandidates,
  onToggleAutoApply,
  onStart,
  onPause,
  onResume,
  onNextStep,
  onPrevStep,
  onFinishNow,
  onApplySolution,
  onReset,
  onCompare,
}) => {
  const isBusy = status === 'LOADING';
  const activeResult = algorithm === 'BACKTRACKING' ? btTrace : bnbTrace;

  return (
    <section className="board-card solver-visualizer-card" id="algorithm-visualizer-section">
      <div className="panel-header">
        <div className="title-icon-row">
          <Activity size={18} />
          <h3>Algorithm Visualizer — Animated Search Tree &amp; Java Execution</h3>
          {executionSource && (
            <span className="algo-source-badge">
              {executionSource === 'backend' ? 'Backend Engine' : 'Local Engine'}
            </span>
          )}
        </div>
        <div className="segmented-row" style={{ margin: 0 }}>
          <button
            type="button"
            className={`seg-btn ${algorithm === 'BACKTRACKING' ? 'active' : ''}`}
            disabled={isBusy}
            onClick={() => onSelectAlgorithm('BACKTRACKING')}
          >
            Backtracking
          </button>
          <button
            type="button"
            className={`seg-btn ${algorithm === 'BRANCH_BOUND' ? 'active' : ''}`}
            disabled={isBusy}
            onClick={() => onSelectAlgorithm('BRANCH_BOUND')}
          >
            Branch &amp; Bound
          </button>
        </div>
      </div>

      <p className="muted-text" style={{ marginTop: 4 }}>
        {algorithm === 'BACKTRACKING'
          ? 'Executes BacktrackingSolver in row-major DFS order, synchronizing the grid, progressive search tree, and live Java lines.'
          : 'Executes BranchBoundSolver with MRV selection, domain reduction, cage & tower visibility bounds, synchronized with search tree pruning and live Java lines.'}
      </p>

      <div className="solver-controls-row">
        {status === 'IDLE' || status === 'ERROR' || status === 'LOADING' ? (
          <button type="button" className="btn-primary" disabled={isBusy} onClick={onStart}>
            <Play size={15} /> {isBusy ? 'Running Solver...' : 'Start Visualizer'}
          </button>
        ) : status === 'PLAYING' ? (
          <button type="button" className="btn-primary" onClick={onPause}>
            <Pause size={15} /> Pause
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={onResume}>
            <Play size={15} /> {status === 'FINISHED' ? 'Replay' : 'Resume'}
          </button>
        )}

        <button
          type="button"
          className="btn-secondary"
          disabled={isBusy || visualSnapshot.stepIndex <= 0}
          onClick={onPrevStep}
        >
          <ChevronLeft size={15} /> Previous Step
        </button>

        <button
          type="button"
          className="btn-secondary"
          disabled={
            isBusy ||
            (visualSnapshot.totalSteps > 0 && visualSnapshot.stepIndex >= visualSnapshot.totalSteps - 1)
          }
          onClick={onNextStep}
        >
          Next Step <ChevronRight size={15} />
        </button>

        <button type="button" className="btn-secondary" disabled={isBusy} onClick={onReset}>
          <RotateCcw size={15} /> Reset
        </button>

        {visualSnapshot.isActive && (
          <button type="button" className="btn-secondary" onClick={onFinishNow}>
            <FastForward size={15} /> {autoApply ? 'Finish & Apply' : 'Jump to End'}
          </button>
        )}

        {visualSnapshot.isActive && hasSolvedBoard && !autoApply && (
          <button type="button" className="btn-primary" onClick={onApplySolution}>
            <CheckCircle2 size={15} /> Apply Solution
          </button>
        )}

        <button type="button" className="btn-secondary" disabled={comparing} onClick={onCompare}>
          <BarChart3 size={15} /> {comparing ? 'Comparing...' : 'Compare Both'}
        </button>
      </div>

      <div className="solver-options-row">
        <div className="camera-slider">
          <label htmlFor="solver-speed-slider">Speed ({speedMs} ms/step)</label>
          <input
            id="solver-speed-slider"
            type="range"
            min={20}
            max={1000}
            step={20}
            value={speedMs}
            onChange={(e) => onSetSpeedMs(Number(e.target.value))}
          />
        </div>

        <label className="solver-checkbox">
          <input
            type="checkbox"
            checked={autoApply}
            onChange={(e) => onToggleAutoApply(e.target.checked)}
          />
          <span>Auto-solve (apply answer when done)</span>
        </label>

        {algorithm === 'BRANCH_BOUND' && (
          <label className="solver-checkbox">
            <input
              type="checkbox"
              checked={showCandidates}
              onChange={(e) => onToggleCandidates(e.target.checked)}
            />
            <span>Show cell candidate domains</span>
          </label>
        )}
      </div>

      {activeResult && (
        <div className="solver-stats-grid">
          <div className="stat-tile">
            <span>Status</span>
            <strong>{activeResult.solved ? 'Solved' : 'Unsolved'}</strong>
          </div>
          <div className="stat-tile">
            <span>Nodes Explored</span>
            <strong>
              {'nodesVisited' in activeResult ? activeResult.nodesVisited : activeResult.nodesExplored}
            </strong>
          </div>
          <div className="stat-tile">
            <span>Pruned Branches</span>
            <strong>{'prunedBranches' in activeResult ? activeResult.prunedBranches : '—'}</strong>
          </div>
          <div className="stat-tile">
            <span>Execution Time</span>
            <strong>{activeResult.elapsedMs} ms</strong>
          </div>
        </div>
      )}

      {visualSnapshot.isActive && (
        <>
          <div className="solver-progress-track">
            <div
              className="solver-progress-fill"
              style={{
                width: `${
                  visualSnapshot.totalSteps > 0
                    ? Math.round(((visualSnapshot.stepIndex + 1) * 100) / visualSnapshot.totalSteps)
                    : 0
                }%`,
              }}
            />
          </div>
          <div
            className={`validation-banner ${
              visualSnapshot.stepAction === 'REJECT_CONSTRAINT' ||
              visualSnapshot.stepAction === 'BACKTRACK_REMOVE' ||
              visualSnapshot.stepAction === 'PRUNE_BOUND' ||
              visualSnapshot.stepAction === 'BACKTRACK'
                ? 'has-errors'
                : ''
            }`}
          >
            <div>
              <strong>
                Step {visualSnapshot.stepIndex + 1} / {visualSnapshot.totalSteps}
                {' • '}
                {ACTION_LABELS[currentStepMeta?.eventType ?? visualSnapshot.stepAction ?? ''] ??
                  visualSnapshot.stepAction}
                :
              </strong>{' '}
              {visualSnapshot.stepReason}
              {visualSnapshot.traceTruncated && (
                <div className="muted-text">
                  Trace capped at {visualSnapshot.totalSteps} recorded steps; backend metrics remain exact.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Synchronized Animated Search Tree + Live Java Source Code Viewer */}
      <div className="algo-dual-views">
        <SearchTreeVisualizer
          algorithm={algorithm}
          steps={activeSteps}
          stepIndex={visualSnapshot.stepIndex}
          solved={Boolean(activeResult?.solved)}
        />
        <JavaCodeViewer
          source={activeSource}
          activeMethod={currentStepMeta?.methodName}
          activeLineNumber={currentStepMeta?.lineNumber}
        />
      </div>

      {noticeMsg && (
        <p className="muted-text" style={{ marginTop: 8 }}>
          {noticeMsg}
        </p>
      )}

      {errorMsg && <div className="inline-error">{errorMsg}</div>}

      {comparison && (
        <div className="history-table-wrap" style={{ marginTop: 14 }}>
          <table className="history-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Backtracking</th>
                <th>Branch-and-Bound</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Solved</td>
                <td>{comparison.backtracking.solved ? 'Yes' : 'No'}</td>
                <td>{comparison.branchBound.solved ? 'Yes' : 'No'}</td>
              </tr>
              <tr>
                <td>Nodes explored</td>
                <td>{comparison.backtracking.nodesVisited}</td>
                <td>{comparison.branchBound.nodesExplored}</td>
              </tr>
              <tr>
                <td>Pruned branches</td>
                <td>N/A</td>
                <td>{comparison.branchBound.prunedBranches}</td>
              </tr>
              <tr>
                <td>Execution time</td>
                <td>{comparison.backtracking.elapsedMs} ms</td>
                <td>{comparison.branchBound.elapsedMs} ms</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
