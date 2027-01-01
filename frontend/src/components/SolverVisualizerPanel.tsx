import React from 'react';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { PlaybackStatus, SolverAlgorithm, SolverVisualSnapshot } from '../hooks/useSolverVisualizer';
import {
  BacktrackingTraceResponse,
  BranchBoundTraceResponse,
  SolverComparisonResponse,
} from '../types/multiplayer';

interface SolverVisualizerPanelProps {
  algorithm: SolverAlgorithm;
  status: PlaybackStatus;
  speedMs: number;
  showCandidates: boolean;
  errorMsg: string;
  btTrace: BacktrackingTraceResponse | null;
  bnbTrace: BranchBoundTraceResponse | null;
  comparison: SolverComparisonResponse | null;
  comparing: boolean;
  visualSnapshot: SolverVisualSnapshot;
  onSelectAlgorithm: (algo: SolverAlgorithm) => void;
  onSetSpeedMs: (ms: number) => void;
  onToggleCandidates: (show: boolean) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onNextStep: () => void;
  onPrevStep: () => void;
  onReset: () => void;
  onCompare: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  TEST_CANDIDATE: 'Candidate Test',
  PLACE_ACCEPTED: 'Placed',
  REJECT_CONSTRAINT: 'Constraint Rejected',
  BACKTRACK_REMOVE: 'Backtrack',
  DOMAIN_REDUCTION: 'Domain Reduction',
  MRV_SELECT: 'MRV Selected',
  BRANCH_ASSIGN: 'Branching',
  PRUNE_BOUND: 'Pruned Bound',
  SOLUTION_FOUND: 'Solution Found',
};

export const SolverVisualizerPanel: React.FC<SolverVisualizerPanelProps> = ({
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
  onSelectAlgorithm,
  onSetSpeedMs,
  onToggleCandidates,
  onStart,
  onPause,
  onResume,
  onNextStep,
  onPrevStep,
  onReset,
  onCompare,
}) => {
  const isBusy = status === 'LOADING';
  const activeResult = algorithm === 'BACKTRACKING' ? btTrace : bnbTrace;

  return (
    <section className="board-card solver-visualizer-card">
      <div className="panel-header">
        <div className="title-icon-row">
          <Activity size={18} />
          <h3>Backend Solver Visualizer</h3>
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
          ? 'Executes the backend BacktrackingSolver in row-major order, highlighting candidate tests, placements, constraint rejections, and backtracks.'
          : 'Executes the backend BranchBoundSolver with MRV cell selection, domain reduction, cage arithmetic bounds, tower visibility bounds, and pruning.'}
      </p>

      <div className="solver-controls-row">
        {status === 'IDLE' || status === 'ERROR' || status === 'LOADING' ? (
          <button type="button" className="btn-primary" disabled={isBusy} onClick={onStart}>
            <Play size={15} /> {isBusy ? 'Running Backend...' : 'Start'}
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
          <ChevronLeft size={15} /> Prev Step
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
            min={80}
            max={1200}
            step={40}
            value={speedMs}
            onChange={(e) => onSetSpeedMs(Number(e.target.value))}
          />
        </div>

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
          <div className="solver-legend-row">
            <span className="legend-chip given">Fixed Clue</span>
            <span className="legend-chip testing">Testing / Branching</span>
            <span className="legend-chip accepted">Accepted / Reduced</span>
            <span className="legend-chip rejected">Rejected / Backtrack</span>
            {algorithm === 'BRANCH_BOUND' && (
              <>
                <span className="legend-chip mrv">MRV Selected</span>
                <span className="legend-chip pruned">Pruned Bound</span>
              </>
            )}
          </div>
        </>
      )}

      {visualSnapshot.isActive && (
        <div
          className={`validation-banner ${
            visualSnapshot.stepAction === 'REJECT_CONSTRAINT' ||
            visualSnapshot.stepAction === 'BACKTRACK_REMOVE' ||
            visualSnapshot.stepAction === 'PRUNE_BOUND'
              ? 'has-errors'
              : ''
          }`}
        >
          <div>
            <strong>
              Step {visualSnapshot.stepIndex + 1} / {visualSnapshot.totalSteps}
              {visualSnapshot.stepAction
                ? ` • ${ACTION_LABELS[visualSnapshot.stepAction] ?? visualSnapshot.stepAction}`
                : ''}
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
