import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { SolverAlgorithm } from '../hooks/useSolverVisualizer';
import { BacktrackingTraceStep, BranchBoundTraceStep } from '../types/multiplayer';

export type TreeNodeStatus =
  | 'UNEXPLORED'
  | 'EXPLORING'
  | 'VALID_CANDIDATE'
  | 'REJECTED'
  | 'PRUNED'
  | 'BACKTRACKED'
  | 'SOLUTION_PATH';

export interface SearchTreeStepInput {
  stepIndex: number;
  nodeId?: number | null;
  parentNodeId?: number | null;
  depth?: number;
  row: number;
  col: number;
  value: number;
  reason: string;
  eventType?: string;
  branchStatus?: string;
  currentDomain?: number[];
  previousDomain?: number[];
}

interface BuiltTreeNode {
  id: number;
  parentId: number | null;
  depth: number;
  label: string;
  subLabel: string;
  domainSummary: string;
  status: TreeNodeStatus;
  reason: string;
  children: number[];
  firstSeenStep: number;
}

interface LayoutNode extends BuiltTreeNode {
  x: number;
  y: number;
}

interface SearchTreeVisualizerProps {
  algorithm: SolverAlgorithm;
  steps: (BacktrackingTraceStep | BranchBoundTraceStep)[];
  stepIndex: number;
  solved: boolean;
}

const MAX_RENDERED_NODES = 120;

const STATUS_LABELS: Record<TreeNodeStatus, string> = {
  UNEXPLORED: 'Unexplored',
  EXPLORING: 'Exploring',
  VALID_CANDIDATE: 'Valid Candidate',
  REJECTED: 'Rejected',
  PRUNED: 'Pruned Branch',
  BACKTRACKED: 'Backtracked',
  SOLUTION_PATH: 'Solution Path',
};

function normalizeStatus(raw?: string, eventType?: string): TreeNodeStatus {
  if (raw === 'SOLUTION_PATH' || eventType === 'SOLUTION_FOUND') return 'SOLUTION_PATH';
  if (raw === 'REJECTED') return 'REJECTED';
  if (raw === 'PRUNED' || eventType === 'BRANCH_PRUNED') return 'PRUNED';
  if (raw === 'BACKTRACKED' || eventType === 'BACKTRACK') return 'BACKTRACKED';
  if (raw === 'VALID_CANDIDATE') return 'VALID_CANDIDATE';
  if (raw === 'UNEXPLORED') return 'UNEXPLORED';
  return 'EXPLORING';
}

function formatDomainTransition(prev?: number[], curr?: number[]): string {
  const fmt = (arr: number[]) => `{${arr.join(',')}}`;
  if (prev && prev.length > 0 && curr && curr.length > 0 && prev.join(',') !== curr.join(',')) {
    return `${fmt(prev)} → ${fmt(curr)}`;
  }
  if (curr && curr.length > 0) return fmt(curr);
  if (prev && prev.length > 0) return fmt(prev);
  return '';
}

export const SearchTreeVisualizer: React.FC<SearchTreeVisualizerProps> = ({
  algorithm,
  steps,
  stepIndex,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panState = useRef<{ active: boolean; startX: number; startY: number; scrollL: number; scrollT: number }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollL: 0,
    scrollT: 0,
  });

  const treeData = useMemo(() => {
    const empty = {
      nodes: new Map<number, LayoutNode>(),
      ordered: [] as LayoutNode[],
      activeNodeId: null as number | null,
      totalCreated: 0,
      truncatedForRender: false,
      width: 440,
      height: 240,
    };
    if (stepIndex < 0 || steps.length === 0) return empty;

    const slice = steps.slice(0, Math.min(stepIndex + 1, steps.length));
    const nodeMap = new Map<number, BuiltTreeNode>();

    nodeMap.set(0, {
      id: 0,
      parentId: null,
      depth: 0,
      label: 'Root',
      subLabel: 'Initial Grid',
      domainSummary: '',
      status: 'EXPLORING',
      reason: slice[0]?.reason ?? 'Root search state',
      children: [],
      firstSeenStep: 0,
    });

    let activeNodeId: number | null = 0;

    for (let i = 0; i < slice.length; i++) {
      const s = slice[i] as SearchTreeStepInput;
      const nid = typeof s.nodeId === 'number' ? s.nodeId : 0;
      const pid = typeof s.parentNodeId === 'number' ? s.parentNodeId : null;
      const depth = typeof s.depth === 'number' ? s.depth : 0;
      const status = normalizeStatus(s.branchStatus, s.eventType);
      const domSummary = formatDomainTransition(s.previousDomain, s.currentDomain);

      // Demote previous EXPLORING node when recursion moves to a new node
      if (activeNodeId !== null && activeNodeId !== nid && nodeMap.has(activeNodeId)) {
        const prevNode = nodeMap.get(activeNodeId)!;
        if (prevNode.status === 'EXPLORING') {
          prevNode.status = 'VALID_CANDIDATE';
        }
      }

      if (!nodeMap.has(nid)) {
        const label =
          nid === 0
            ? 'Root'
            : s.row >= 0 && s.col >= 0 && s.value > 0
            ? `[${s.row + 1},${s.col + 1}]=${s.value}`
            : `Node #${nid}`;
        const subLabel =
          s.eventType === 'MRV_SELECTED'
            ? `MRV (${s.row + 1},${s.col + 1})`
            : s.eventType === 'VALUE_ASSIGNED'
            ? 'Unit Forced'
            : s.eventType === 'BRANCH_CREATED'
            ? 'Branch'
            : s.value > 0
            ? `Try ${s.value}`
            : '';
        nodeMap.set(nid, {
          id: nid,
          parentId: pid,
          depth,
          label,
          subLabel,
          domainSummary: domSummary,
          status,
          reason: s.reason,
          children: [],
          firstSeenStep: i,
        });
        if (pid !== null && nodeMap.has(pid)) {
          const parent = nodeMap.get(pid)!;
          if (!parent.children.includes(nid)) {
            parent.children.push(nid);
          }
        }
      } else {
        const existing = nodeMap.get(nid)!;
        if (existing.status !== 'SOLUTION_PATH') {
          if (s.eventType === 'BACKTRACK' && existing.status === 'PRUNED') {
            existing.status = 'PRUNED';
          } else {
            existing.status = status;
          }
        }
        existing.reason = s.reason;
        if (domSummary) {
          existing.domainSummary = domSummary;
        }
        if (s.row >= 0 && s.col >= 0 && s.eventType === 'CELL_SELECTED') {
          existing.subLabel = `→ [${s.row + 1},${s.col + 1}]`;
        } else if (s.row >= 0 && s.col >= 0 && s.eventType === 'MRV_SELECTED') {
          const candsTxt = s.currentDomain?.length ? ` {${s.currentDomain.join(',')}}` : '';
          existing.subLabel = `MRV [${s.row + 1},${s.col + 1}]${candsTxt}`;
        }
      }

      if (s.eventType === 'BACKTRACK' && pid !== null && nodeMap.has(pid)) {
        activeNodeId = pid;
        const parent = nodeMap.get(pid)!;
        if (parent.status !== 'SOLUTION_PATH') {
          parent.status = 'EXPLORING';
        }
      } else {
        activeNodeId = nid;
      }
    }

    // Highlight complete Root -> solution leaf path when SOLUTION_FOUND step is reached
    const currentStep = slice[slice.length - 1] as SearchTreeStepInput;
    if (currentStep?.eventType === 'SOLUTION_FOUND' || currentStep?.branchStatus === 'SOLUTION_PATH') {
      let cur: number | null = typeof currentStep.nodeId === 'number' ? currentStep.nodeId : activeNodeId;
      while (cur !== null) {
        const solvedNode: BuiltTreeNode | undefined = nodeMap.get(cur);
        if (!solvedNode) break;
        solvedNode.status = 'SOLUTION_PATH';
        cur = solvedNode.parentId;
      }
    }

    // Keep UI responsive for large trees by retaining active ancestry + recent nodes
    const totalCreated = nodeMap.size;
    let visibleIds: Set<number> | null = null;
    let truncatedForRender = false;
    if (totalCreated > MAX_RENDERED_NODES) {
      truncatedForRender = true;
      visibleIds = new Set<number>([0]);
      let anc: number | null = activeNodeId;
      while (anc !== null) {
        const ancNode: BuiltTreeNode | undefined = nodeMap.get(anc);
        if (!ancNode) break;
        visibleIds.add(anc);
        anc = ancNode.parentId;
      }
      const recentFirst = Array.from(nodeMap.values()).sort((a, b) => b.firstSeenStep - a.firstSeenStep);
      for (const n of recentFirst) {
        if (visibleIds.size >= MAX_RENDERED_NODES) break;
        visibleIds.add(n.id);
        let p: number | null = n.parentId;
        while (p !== null) {
          const parentNode: BuiltTreeNode | undefined = nodeMap.get(p);
          if (!parentNode) break;
          visibleIds.add(p);
          p = parentNode.parentId;
        }
      }
    }

    const nodeW = 104;
    const nodeH = 44;
    const gapX = 16;
    const levelH = 74;
    const padX = 28;
    const padY = 26;

    let leafCursor = 0;
    const layoutMap = new Map<number, LayoutNode>();
    let maxDepth = 0;

    const assignCoords = (id: number): number => {
      const node = nodeMap.get(id);
      if (!node) return 0;
      maxDepth = Math.max(maxDepth, node.depth);
      const visChildren = node.children.filter((cid) => !visibleIds || visibleIds.has(cid));
      let cx: number;
      if (visChildren.length === 0) {
        cx = padX + leafCursor * (nodeW + gapX) + nodeW / 2;
        leafCursor++;
      } else {
        const childXs = visChildren.map((cid) => assignCoords(cid));
        cx = (childXs[0] + childXs[childXs.length - 1]) / 2;
      }
      const cy = padY + node.depth * levelH + nodeH / 2;
      layoutMap.set(id, { ...node, children: visChildren, x: cx, y: cy });
      return cx;
    };

    assignCoords(0);

    const ordered = Array.from(layoutMap.values());
    const maxX = ordered.reduce((m, n) => Math.max(m, n.x), 220);
    return {
      nodes: layoutMap,
      ordered,
      activeNodeId,
      totalCreated,
      truncatedForRender,
      width: Math.max(440, maxX + nodeW / 2 + padX),
      height: Math.max(240, padY * 2 + (maxDepth + 1) * levelH),
    };
  }, [steps, stepIndex]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || treeData.activeNodeId === null || panState.current.active) return;
    const active = treeData.nodes.get(treeData.activeNodeId);
    if (!active) return;

    const targetLeft = Math.max(0, active.x * zoom - container.clientWidth / 2);
    const targetTop = Math.max(0, active.y * zoom - container.clientHeight / 2);
    container.scrollTo({
      left: targetLeft,
      top: targetTop,
      behavior: 'smooth',
    });
  }, [treeData, zoom]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.tree-node-group')) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    panState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollL: container.scrollLeft,
      scrollT: container.scrollTop,
    };
    setIsPanning(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panState.current.active || !scrollContainerRef.current) return;
    const dx = e.clientX - panState.current.startX;
    const dy = e.clientY - panState.current.startY;
    scrollContainerRef.current.scrollLeft = panState.current.scrollL - dx;
    scrollContainerRef.current.scrollTop = panState.current.scrollT - dy;
  };

  const handleMouseUp = () => {
    if (panState.current.active) {
      panState.current.active = false;
      setIsPanning(false);
    }
  };

  const inspectedNode =
    selectedNodeId !== null && treeData.nodes.has(selectedNodeId)
      ? treeData.nodes.get(selectedNodeId)!
      : treeData.activeNodeId !== null
      ? treeData.nodes.get(treeData.activeNodeId) ?? null
      : null;

  return (
    <div className={`algo-tree-panel ${expanded ? 'expanded' : ''}`}>
      <div className="panel-header" style={{ marginBottom: 8 }}>
        <div className="title-icon-row">
          <GitBranch size={16} />
          <h4 style={{ margin: 0 }}>
            {algorithm === 'BACKTRACKING' ? 'DFS Backtracking Search Tree' : 'Branch & Bound Search Tree'}
          </h4>
        </div>
        <div className="tree-header-meta">
          <span className="muted-text" style={{ fontSize: '0.76rem' }}>
            Nodes: <strong>{treeData.totalCreated}</strong>
            {treeData.truncatedForRender ? ` (${treeData.ordered.length} shown)` : ''}
          </span>
          <div className="tree-zoom-controls">
            <button
              type="button"
              className="icon-btn"
              title="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Reset zoom (100%)"
              onClick={() => setZoom(1)}
              style={{ fontSize: '0.72rem', fontWeight: 700, padding: '2px 6px' }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Zoom in"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={expanded ? 'Collapse tree' : 'Expand tree'}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>
        </div>
      </div>

      {stepIndex < 0 ? (
        <div className="tree-empty-placeholder">
          <p className="muted-text" style={{ margin: 0 }}>
            Press <strong>Start Visualizer</strong> or <strong>Next Step</strong> to animate the search tree from Root.
          </p>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className={`tree-svg-viewport ${isPanning ? 'is-panning' : ''}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <svg
            width={Math.round(treeData.width * zoom)}
            height={Math.round(treeData.height * zoom)}
            viewBox={`0 0 ${treeData.width} ${treeData.height}`}
            className="tree-svg"
          >
            {/* Edges */}
            {treeData.ordered.map((node) => {
              if (node.parentId === null) return null;
              const parent = treeData.nodes.get(node.parentId);
              if (!parent) return null;
              const x1 = parent.x;
              const y1 = parent.y + 20;
              const x2 = node.x;
              const y2 = node.y - 20;
              const midY = (y1 + y2) / 2;
              const isCurrent = node.id === treeData.activeNodeId;
              return (
                <path
                  key={`edge-${parent.id}-${node.id}`}
                  d={`M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`}
                  className={[
                    'tree-edge',
                    `tree-edge-${node.status.toLowerCase()}`,
                    isCurrent ? 'tree-edge-active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                />
              );
            })}

            {/* Nodes */}
            {treeData.ordered.map((node) => {
              const isCurrent = node.id === treeData.activeNodeId;
              const nodeW = 98;
              const nodeH = 40;
              return (
                <g
                  key={`node-${node.id}`}
                  transform={`translate(${node.x - nodeW / 2}, ${node.y - nodeH / 2})`}
                  className={[
                    'tree-node-group',
                    `tree-node-${node.status.toLowerCase()}`,
                    isCurrent ? 'is-current-node' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setSelectedNodeId(node.id)}
                >
                  <rect width={nodeW} height={nodeH} rx={8} ry={8} className="tree-node-rect" />
                  <text x={nodeW / 2} y={node.subLabel ? 16 : 24} textAnchor="middle" className="tree-node-title">
                    {node.label}
                  </text>
                  {node.subLabel && (
                    <text x={nodeW / 2} y={31} textAnchor="middle" className="tree-node-sub">
                      {node.subLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="tree-legend-strip">
        <span className="tree-dot exploring">Exploring</span>
        <span className="tree-dot valid">Valid</span>
        <span className="tree-dot rejected">Rejected</span>
        <span className="tree-dot pruned">Pruned</span>
        <span className="tree-dot backtracked">Backtracked</span>
        <span className="tree-dot solution">Solution Path</span>
        {selectedNodeId !== null && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSelectedNodeId(null)}
            style={{ marginLeft: 'auto', fontSize: '0.72rem', padding: '1px 6px' }}
          >
            <RotateCcw size={11} /> Follow Active
          </button>
        )}
      </div>

      {inspectedNode && stepIndex >= 0 && (
        <div className="tree-node-inspector">
          <strong>{inspectedNode.label}</strong> ({STATUS_LABELS[inspectedNode.status]}
          {inspectedNode.domainSummary ? ` • Domain: ${inspectedNode.domainSummary}` : ''}):{' '}
          <span>{inspectedNode.reason}</span>
        </div>
      )}
    </div>
  );
};
