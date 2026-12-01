import { useEffect, useMemo, useState } from 'react';
import { Filter, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type {
  BlastEdge,
  BlastNode,
  CounterfactualSwitch,
  TimelineEvent,
} from '../types/forensics';
import {
  computeSimulatedBlastGraph,
  filterCriticalPath,
} from '../utils/forensicsLogic';

interface BlastGraphSimulatorProps {
  architectureStyle: string;
  nodes: BlastNode[];
  edges: BlastEdge[];
  counterfactuals: CounterfactualSwitch[];
  timeline: TimelineEvent[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

export function BlastGraphSimulator({
  architectureStyle,
  nodes,
  edges,
  counterfactuals,
  timeline,
  selectedNodeId,
  onSelectNode,
}: BlastGraphSimulatorProps) {
  const [stripNoise, setStripNoise] = useState(false);
  const [activeSwitches, setActiveSwitches] = useState<string[]>([]);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState<number>(0);

  useEffect(() => {
    if (!isReplaying || timeline.length === 0) return;
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => {
        const next = (prev + 1) % timeline.length;
        const target = timeline[next];
        if (target?.linkedNodeId) {
          onSelectNode(target.linkedNodeId);
        }
        return next;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isReplaying, timeline, onSelectNode]);

  function stepTimeline(delta: number) {
    if (timeline.length === 0) return;
    setIsReplaying(false);
    const next = (replayIndex + delta + timeline.length) % timeline.length;
    setReplayIndex(next);
    const target = timeline[next];
    if (target?.linkedNodeId) onSelectNode(target.linkedNodeId);
  }

  function toggleReplay() {
    if (timeline.length === 0) return;
    if (!isReplaying) {
      const target = timeline[replayIndex] ?? timeline[0];
      if (target?.linkedNodeId) onSelectNode(target.linkedNodeId);
      setIsReplaying(true);
    } else {
      setIsReplaying(false);
    }
  }

  const { nodes: visibleNodes, edges: visibleEdges, hiddenCount } = useMemo(
    () => filterCriticalPath(nodes, edges, stripNoise),
    [nodes, edges, stripNoise]
  );

  const simulation = useMemo(
    () => computeSimulatedBlastGraph(nodes, activeSwitches, counterfactuals),
    [nodes, activeSwitches, counterfactuals]
  );

  const activeNode =
    visibleNodes.find((n) => n.id === selectedNodeId) ??
    visibleNodes.find((n) => n.role === 'origin') ??
    visibleNodes[0] ??
    null;

  function toggleCounterfactual(id: string) {
    setActiveSwitches((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  const spineCount = Math.max(
    visibleNodes.filter((n) => n.role !== 'noise').length,
    1
  );
  const svgWidth = Math.max(940, spineCount * 228);
  const svgHeight = 256;
  const nodeWidth = 172;
  const nodeHeight = 76;

  const nodePositions = useMemo(() => {
    const spineNodes = visibleNodes.filter((n) => n.role !== 'noise');
    const noiseNodes = visibleNodes.filter((n) => n.role === 'noise');
    const positions: { node: BlastNode; x: number; y: number; cx: number; cy: number }[] = [];

    const count = Math.max(spineNodes.length, 1);
    const usableWidth = svgWidth - 56;
    const stepX = count > 1 ? (usableWidth - nodeWidth) / (count - 1) : 0;

    spineNodes.forEach((node, index) => {
      const x = count === 1 ? (svgWidth - nodeWidth) / 2 : 28 + index * stepX;
      const y = 36;
      positions.push({ node, x, y, cx: x + nodeWidth / 2, cy: y + nodeHeight / 2 });
    });

    const noiseCount = noiseNodes.length;
    noiseNodes.forEach((node, idx) => {
      const fraction = (idx + 1) / (noiseCount + 1);
      const x = Math.round(fraction * (svgWidth - nodeWidth));
      const y = 156;
      positions.push({ node, x, y, cx: x + nodeWidth / 2, cy: y + nodeHeight / 2 });
    });

    return positions;
  }, [visibleNodes, svgWidth]);

  const posMap = useMemo(
    () => new Map(nodePositions.map((p) => [p.node.id, p])),
    [nodePositions]
  );

  return (
    <section
      aria-label="Causal Blast Graph and What-If Simulator"
      className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
            Causal Blast Graph
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:inline truncate">
            · {architectureStyle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activeSwitches.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveSwitches([])}
              className="px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => setStripNoise((v) => !v)}
            aria-pressed={stripNoise}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              stripNoise
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            {stripNoise ? `Critical Path (${hiddenCount} hidden)` : 'Critical Path Only'}
          </button>
        </div>
      </div>

      {/* Airy Dot-Grid Vector Canvas */}
      <div className="px-4 pt-5 pb-3 bg-[#FAFAFA] dark:bg-[#0B0B0E] overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ minWidth: `${Math.max(680, Math.round(svgWidth * 0.78))}px` }}
          className="w-full h-[244px] select-none"
          role="img"
          aria-label={`Blast graph with ${visibleNodes.length} system layers`}
        >
          <defs>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#71717A" />
            </marker>
            <marker
              id="arrow-emerald"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
            </marker>
            <marker
              id="arrow-violet"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#6366F1" />
            </marker>
            <marker
              id="arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#A1A1AA" />
            </marker>
          </defs>

          {/* Subtle Dual-Theme Dot Grid */}
          <pattern id="studio-grid-dots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.9" className="fill-zinc-300/80 dark:fill-zinc-800" />
          </pattern>
          <rect width={svgWidth} height={svgHeight} fill="url(#studio-grid-dots)" />

          {/* Edges */}
          {visibleEdges.map((edge) => {
            const fromPos = posMap.get(edge.from);
            const toPos = posMap.get(edge.to);
            if (!fromPos || !toPos) return null;

            const isNoiseEdge = fromPos.node.role === 'noise' || toPos.node.role === 'noise';
            const isForward = fromPos.x + nodeWidth < toPos.x;
            const startX = isForward ? fromPos.x + nodeWidth : fromPos.cx;
            const startY = isForward
              ? fromPos.cy
              : fromPos.cy < toPos.cy
                ? fromPos.y + nodeHeight
                : fromPos.y;
            const endX = isForward ? toPos.x - 4 : toPos.cx;
            const endY = isForward
              ? toPos.cy
              : fromPos.cy < toPos.cy
                ? toPos.y - 4
                : toPos.y + nodeHeight + 4;
            const midX = (startX + endX) / 2;
            const midY = (startY + endY) / 2;
            const pathD = isForward
              ? `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
              : `M ${startX} ${startY} Q ${midX} ${midY + (fromPos.y === toPos.y ? -42 : 0)}, ${endX} ${endY}`;

            const labelY = isNoiseEdge
              ? (startY + endY) / 2 - 8
              : Math.min(startY, endY) - 11;

            const sourceStatus = simulation.nodeStatuses[edge.from];
            const targetStatus = simulation.nodeStatuses[edge.to];
            const isRecovered = targetStatus === 'recovered' || sourceStatus === 'recovered';
            const isMitigated =
              !isRecovered && (targetStatus === 'mitigated' || sourceStatus === 'mitigated');
            const isCritical = edge.isCriticalPath;

            const baseStroke = isRecovered
              ? '#10B981'
              : isMitigated
                ? '#6366F1'
                : isCritical
                  ? '#71717A'
                  : '#A1A1AA';
            const flowStroke = isRecovered
              ? '#10B981'
              : isMitigated
                ? '#6366F1'
                : '#52525B';

            return (
              <g
                key={edge.id}
                data-edge-status={isRecovered ? 'recovered' : isMitigated ? 'mitigated' : 'active'}
              >
                <path
                  d={pathD}
                  fill="none"
                  stroke={baseStroke}
                  strokeWidth={isCritical ? 1.5 : 1.15}
                  strokeOpacity={isRecovered || isMitigated ? 0.55 : 0.35}
                  markerEnd={
                    isRecovered
                      ? 'url(#arrow-emerald)'
                      : isMitigated
                        ? 'url(#arrow-violet)'
                        : isCritical
                          ? 'url(#arrow-active)'
                          : 'url(#arrow-muted)'
                  }
                />
                {isCritical && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={flowStroke}
                    strokeWidth={1.6}
                    strokeOpacity={isRecovered || isMitigated ? 0.95 : 0.65}
                    className="animate-signal-flow"
                  />
                )}
                {edge.label && (
                  <text
                    x={midX}
                    y={labelY}
                    textAnchor="middle"
                    paintOrder="stroke"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    className="fill-zinc-500 dark:fill-zinc-400 stroke-[#FAFAFA] dark:stroke-[#0B0B0E] text-[9.5px] font-mono"
                  >
                    {edge.label.length > 20 ? `${edge.label.slice(0, 19)}…` : edge.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Crisp Monochrome Nodes with Semantic Status Dots */}
          {nodePositions.map(({ node, x, y }) => {
            const simStatus = simulation.nodeStatuses[node.id] ?? 'normal';
            const isSelected = activeNode?.id === node.id;

            let dotFill = '#A1A1AA';
            let statusLabel = node.layer;
            let strokeAttr = '#D4D4D8';
            let rectClasses =
              'fill-white dark:fill-[#141418] stroke-zinc-300 dark:stroke-zinc-800';
            let statusTextClass = 'fill-zinc-500 dark:fill-zinc-400';

            if (simStatus === 'recovered') {
              dotFill = '#10B981';
              statusLabel = 'Recovered';
              strokeAttr = '#10B981';
              rectClasses =
                'fill-emerald-50/60 dark:fill-emerald-950/30 stroke-emerald-500/80 dark:stroke-emerald-500/70';
              statusTextClass = 'fill-emerald-700 dark:fill-emerald-400';
            } else if (simStatus === 'mitigated') {
              dotFill = '#6366F1';
              statusLabel = 'Mitigated';
              strokeAttr = '#6366F1';
              rectClasses =
                'fill-indigo-50/60 dark:fill-indigo-950/30 stroke-indigo-500/80 dark:stroke-indigo-400/70';
              statusTextClass = 'fill-indigo-700 dark:fill-indigo-300';
            } else if (simStatus === 'crash') {
              dotFill = '#E11D48';
              statusLabel = 'Crash Point';
              strokeAttr = '#E11D48';
              rectClasses =
                'fill-white dark:fill-[#141418] stroke-rose-400/80 dark:stroke-rose-500/70';
              statusTextClass = 'fill-rose-600 dark:fill-rose-400';
            } else if (simStatus === 'origin') {
              dotFill = '#D97706';
              statusLabel = 'Root Origin';
              strokeAttr = '#D97706';
              rectClasses =
                'fill-white dark:fill-[#141418] stroke-amber-400/80 dark:stroke-amber-500/70';
              statusTextClass = 'fill-amber-700 dark:fill-amber-400';
            } else if (node.role === 'noise') {
              dotFill = '#A1A1AA';
              statusLabel = 'Noise / Proxy';
              strokeAttr = '#E4E4E7';
              rectClasses =
                'fill-zinc-50 dark:fill-[#111114] stroke-zinc-200 dark:stroke-zinc-800';
              statusTextClass = 'fill-zinc-400 dark:fill-zinc-500';
            }

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                data-testid="blast-graph-node"
                data-node-id={node.id}
                data-sim-status={simStatus}
                data-stroke={strokeAttr}
                aria-label={`Inspect node ${node.label} (${statusLabel})`}
                onClick={() => onSelectNode(node.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isSelected && (
                  <rect
                    x={x - 3.5}
                    y={y - 3.5}
                    width={nodeWidth + 7}
                    height={nodeHeight + 7}
                    rx={12}
                    fill="none"
                    className="stroke-zinc-900/40 dark:stroke-zinc-200/45"
                    strokeWidth={1.5}
                  />
                )}
                <rect
                  x={x}
                  y={y}
                  width={nodeWidth}
                  height={nodeHeight}
                  rx={9}
                  strokeWidth={1.25}
                  className={`transition-all duration-200 ${rectClasses}`}
                />
                {/* Semantic status dot */}
                <circle cx={x + 14} cy={y + 18} r={3.25} fill={dotFill} />
                <text
                  x={x + 23}
                  y={y + 21}
                  className={`text-[10px] font-medium transition-colors duration-200 ${statusTextClass}`}
                >
                  {statusLabel.slice(0, 18)}
                </text>
                <text
                  x={x + 12}
                  y={y + 42}
                  className="fill-zinc-950 dark:fill-zinc-50 text-[12px] font-semibold"
                >
                  {node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label}
                </text>
                <text
                  x={x + 12}
                  y={y + 60}
                  className="fill-zinc-500 dark:fill-zinc-400 text-[10px] font-mono"
                >
                  {node.latencyDelta || node.layer.slice(0, 20)}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Quiet Legend Row */}
        <div className="px-2 pt-1 pb-1 flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Origin
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              Crash
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Recovered
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              Mitigated
            </span>
          </div>
          <span>Click any node to inspect telemetry</span>
        </div>
      </div>

      {/* Minimalist What-If Counterfactual Pill Toggles */}
      {counterfactuals.length > 0 && (
        <div className="px-6 py-4 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              What-If Counterfactual Simulator
            </h3>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {activeSwitches.length === 0
                ? 'Toggle an intervention to simulate outcome'
                : `${simulation.recoveredCount} recovered · ${simulation.mitigatedCount} mitigated`}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {counterfactuals.map((sw) => {
              const isOn = activeSwitches.includes(sw.id);
              return (
                <button
                  key={sw.id}
                  type="button"
                  role="switch"
                  aria-checked={isOn}
                  onClick={() => toggleCounterfactual(sw.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors duration-150 cursor-pointer inline-flex items-center gap-2 ${
                    isOn
                      ? sw.outcomeStatus === 'recovered'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                        : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    className={`w-6 h-3.5 rounded-full relative transition-colors duration-150 shrink-0 ${
                      isOn
                        ? sw.outcomeStatus === 'recovered'
                          ? 'bg-emerald-500'
                          : 'bg-indigo-500'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-2.5 h-2.5 rounded-full bg-white transition-transform duration-150 ${
                        isOn ? 'translate-x-2.5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                  <span>{sw.label}</span>
                </button>
              );
            })}
          </div>

          {simulation.activeSummaries.length > 0 && (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border-t border-zinc-100 dark:border-zinc-800/80 pt-2">
              {simulation.activeSummaries.map((item) => (
                <div
                  key={item.label}
                  className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    <span
                      className={`font-medium ${
                        item.status === 'recovered'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-indigo-700 dark:text-indigo-400'
                      }`}
                    >
                      {item.label}:
                    </span>{' '}
                    {item.outcome}
                  </p>
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                    {item.delta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Layer Telemetry Inspector (Hairline Separated, Flat) */}
      {activeNode && (
        <div className="px-6 py-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                {activeNode.label}
              </h3>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">· {activeNode.layer}</span>
            </div>
            {activeNode.latencyDelta && (
              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                T {activeNode.latencyDelta}
              </span>
            )}
          </div>

          <p className="text-xs sm:text-[13px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {activeNode.summary}
          </p>

          {activeNode.telemetry.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 pt-1">
              {activeNode.telemetry.map((t) => (
                <div
                  key={`${activeNode.id}-${t.key}`}
                  className="py-1.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-zinc-500 dark:text-zinc-400 truncate">{t.key}</span>
                  <span
                    className={`font-mono tabular-nums truncate font-medium ${
                      t.status === 'fail'
                        ? 'text-rose-600 dark:text-rose-400'
                        : t.status === 'warn'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {t.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeNode.codeOrRegisterSnippet && (
            <pre className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto leading-relaxed">
              {activeNode.codeOrRegisterSnippet}
            </pre>
          )}
        </div>
      )}

      {/* Time-Travel Failure Timeline (Clean Hairline Columns + Cascade Playback) */}
      {timeline.length > 0 && (
        <div className="border-t border-zinc-200/80 dark:border-zinc-800">
          <div className="px-6 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Failure timeline
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepTimeline(-1)}
                aria-label="Previous timeline step"
                className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 rounded transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleReplay}
                aria-pressed={isReplaying}
                data-testid="timeline-replay-btn"
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md border inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  isReplaying
                    ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50'
                }`}
              >
                {isReplaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {isReplaying ? 'Pause' : 'Replay cascade'}
              </button>
              <button
                type="button"
                onClick={() => stepTimeline(1)}
                aria-label="Next timeline step"
                className="p-1 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 rounded transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-100 dark:divide-zinc-800/80">
            {timeline.map((ev, idx) => {
              const isSynced = activeNode?.id === ev.linkedNodeId;
              const offsetColor =
                ev.severity === 'critical'
                  ? 'text-rose-600 dark:text-rose-400'
                  : ev.severity === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-500 dark:text-zinc-400';

              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setIsReplaying(false);
                    setReplayIndex(idx);
                    onSelectNode(ev.linkedNodeId);
                  }}
                  className={`text-left px-5 py-3.5 transition-colors duration-150 cursor-pointer ${
                    isSynced
                      ? 'bg-zinc-50 dark:bg-zinc-900/70'
                      : 'hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40'
                  }`}
                >
                  <span className={`text-[11px] font-mono font-medium tabular-nums ${offsetColor}`}>
                    {ev.offset}
                  </span>
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 leading-snug mt-1">
                    {ev.title}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed line-clamp-2">
                    {ev.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
