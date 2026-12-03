import type {
  ArBoundingBox,
  AudienceDepth,
  BlastEdge,
  BlastNode,
  CounterfactualSwitch,
  DifferentialSuspect,
  ForensicCase,
  SimulatedNodeStatus,
} from '../types/forensics';

export interface RecalculatedSuspect extends DifferentialSuspect {
  effectiveProbability: number;
  isRuledOut: boolean;
  isPrimaryActive: boolean;
}

/**
 * Recalculates differential diagnosis probabilities when suspects are ruled out.
 * Remaining active suspects are renormalized to sum to 100%, and the highest-probability
 * active suspect is promoted to primary.
 */
export function recalculateSuspects(
  suspects: DifferentialSuspect[],
  ruledOutIds: string[]
): RecalculatedSuspect[] {
  const ruledOutSet = new Set(ruledOutIds);
  const active = suspects.filter((s) => !ruledOutSet.has(s.id));

  if (active.length === 0) {
    return suspects.map((s) => ({
      ...s,
      effectiveProbability: 0,
      isRuledOut: true,
      isPrimaryActive: false,
    }));
  }

  const activeTotal = active.reduce((sum, s) => sum + Math.max(s.probability, 1), 0);

  // Assign rounded percentages and ensure active total sums cleanly to 100
  const rawActive = active.map((s) => ({
    id: s.id,
    exact: (Math.max(s.probability, 1) / activeTotal) * 100,
  }));
  const floored = rawActive.map((item) => ({
    id: item.id,
    val: Math.floor(item.exact),
    remainder: item.exact - Math.floor(item.exact),
  }));
  let diff = 100 - floored.reduce((sum, x) => sum + x.val, 0);
  const byRemainder = [...floored].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < diff && i < byRemainder.length; i++) {
    byRemainder[i].val += 1;
  }
  const probMap = new Map(floored.map((f) => [f.id, f.val]));

  let primaryId = active[0].id;
  let maxProb = -1;
  for (const s of active) {
    const p = probMap.get(s.id) ?? 0;
    if (p > maxProb) {
      maxProb = p;
      primaryId = s.id;
    }
  }

  return suspects.map((s) => {
    const isRuledOut = ruledOutSet.has(s.id);
    return {
      ...s,
      effectiveProbability: isRuledOut ? 0 : (probMap.get(s.id) ?? 0),
      isRuledOut,
      isPrimaryActive: !isRuledOut && s.id === primaryId,
    };
  });
}

export interface BlastSimulationResult {
  nodeStatuses: Record<string, SimulatedNodeStatus>;
  recoveredCount: number;
  mitigatedCount: number;
  activeSummaries: { label: string; outcome: string; delta: string; status: 'recovered' | 'mitigated' }[];
}

/**
 * Evaluates active "What-If" counterfactual switches against the Blast Graph nodes.
 * 'recovered' takes precedence over 'mitigated' when multiple switches affect the same node.
 */
export function computeSimulatedBlastGraph(
  nodes: BlastNode[],
  activeSwitchIds: string[],
  switches: CounterfactualSwitch[]
): BlastSimulationResult {
  const nodeStatuses: Record<string, SimulatedNodeStatus> = {};

  for (const node of nodes) {
    if (node.role === 'origin') {
      nodeStatuses[node.id] = 'origin';
    } else if (node.role === 'crash') {
      nodeStatuses[node.id] = 'crash';
    } else {
      nodeStatuses[node.id] = 'normal';
    }
  }

  const activeSet = new Set(activeSwitchIds);
  const activeSwitches = switches.filter((sw) => activeSet.has(sw.id));
  const activeSummaries: BlastSimulationResult['activeSummaries'] = [];

  const nodeLookup = new Map<string, string>();
  for (const node of nodes) {
    nodeLookup.set(node.id, node.id);
    nodeLookup.set(node.id.trim().toLowerCase(), node.id);
  }

  for (const sw of activeSwitches) {
    activeSummaries.push({
      label: sw.label,
      outcome: sw.simulatedOutcome,
      delta: sw.impactDelta,
      status: sw.outcomeStatus,
    });
    const matchedIds: string[] = [];
    for (const rawId of sw.affectedNodeIds) {
      const resolved = nodeLookup.get(rawId) ?? nodeLookup.get(rawId.trim().toLowerCase());
      if (resolved) matchedIds.push(resolved);
    }
    const targetIds =
      matchedIds.length > 0
        ? matchedIds
        : nodes.filter((n) => n.role === 'crash' || n.role === 'origin').map((n) => n.id);

    for (const nodeId of targetIds) {
      if (!(nodeId in nodeStatuses)) continue;
      if (sw.outcomeStatus === 'recovered') {
        nodeStatuses[nodeId] = 'recovered';
      } else if (nodeStatuses[nodeId] !== 'recovered') {
        nodeStatuses[nodeId] = 'mitigated';
      }
    }
  }

  let recoveredCount = 0;
  let mitigatedCount = 0;
  for (const status of Object.values(nodeStatuses)) {
    if (status === 'recovered') recoveredCount += 1;
    if (status === 'mitigated') mitigatedCount += 1;
  }

  return {
    nodeStatuses,
    recoveredCount,
    mitigatedCount,
    activeSummaries,
  };
}

/**
 * Collapses framework/boilerplate 'noise' nodes when Strip Noise mode is enabled,
 * reconnecting edges across skipped noise hops so the causal path remains unbroken.
 */
export function filterCriticalPath(
  nodes: BlastNode[],
  edges: BlastEdge[],
  stripNoise: boolean
): { nodes: BlastNode[]; edges: BlastEdge[]; hiddenCount: number } {
  if (!stripNoise) {
    return { nodes, edges, hiddenCount: 0 };
  }

  const keptNodes = nodes.filter((n) => n.role !== 'noise');
  const keptIds = new Set(keptNodes.map((n) => n.id));
  const hiddenCount = nodes.length - keptNodes.length;

  if (hiddenCount === 0) {
    return { nodes, edges, hiddenCount: 0 };
  }

  // Build adjacency for bridging across removed noise nodes
  const outgoing = new Map<string, BlastEdge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.from) ?? [];
    list.push(edge);
    outgoing.set(edge.from, list);
  }

  const bridgedEdges: BlastEdge[] = [];
  const seenPairs = new Set<string>();

  for (const start of keptNodes) {
    const queue: { nodeId: string; critical: boolean; label: string }[] = (
      outgoing.get(start.id) ?? []
    ).map((e) => ({ nodeId: e.to, critical: e.isCriticalPath, label: e.label }));
    const visited = new Set<string>([start.id]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.nodeId)) continue;
      visited.add(current.nodeId);

      if (keptIds.has(current.nodeId)) {
        const pairKey = `${start.id}->${current.nodeId}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          bridgedEdges.push({
            id: `bridged-${start.id}-${current.nodeId}`,
            from: start.id,
            to: current.nodeId,
            label: current.label,
            isCriticalPath: current.critical,
          });
        }
      } else {
        const nextEdges = outgoing.get(current.nodeId) ?? [];
        for (const ne of nextEdges) {
          queue.push({
            nodeId: ne.to,
            critical: current.critical || ne.isCriticalPath,
            label: ne.label || current.label,
          });
        }
      }
    }
  }

  return { nodes: keptNodes, edges: bridgedEdges, hiddenCount };
}

/**
 * Validates external URLs to strictly allow http: and https: protocols.
 */
export function sanitizeExternalUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Sanitizes filenames for downloadable Fix Kits.
 */
export function sanitizeFileName(rawName: string, fallback = 'aether9-fix-kit.txt'): string {
  const cleaned = rawName
    .replace(/\.\.+/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+/, '');
  return cleaned.length > 0 ? cleaned.slice(0, 80) : fallback;
}

/**
 * Validates and normalizes AR bounding boxes returned by Gemini (or demo metadata).
 * Supports both 0..1000 and 0..1 float coordinate spaces, swaps inverted edges,
 * enforces minimum visible reticle dimensions, and synthesizes a primary optical
 * inspection reticle when an image was uploaded but the model omitted boxes.
 */
export function normalizeArBoundingBoxes(
  rawBoxes: unknown,
  options?: {
    fallbackTitle?: string;
    fallbackDetail?: string;
    fallbackOriginNodeId?: string;
    fallbackCrashNodeId?: string;
  }
): ArBoundingBox[] {
  const normalized: ArBoundingBox[] = [];

  if (Array.isArray(rawBoxes)) {
    rawBoxes.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') return;
      const rec = entry as Record<string, unknown>;
      const rawCoords = Array.isArray(rec.box2d) ? rec.box2d : [];
      if (rawCoords.length !== 4) return;
      const nums = rawCoords.map((v) => Number(v));
      if (nums.some((n) => !Number.isFinite(n))) return;

      const maxCoord = Math.max(...nums);
      const scale = maxCoord > 0 && maxCoord <= 1 ? 1000 : 1;
      let [ymin, xmin, ymax, xmax] = nums.map((n) => Math.round(n * scale));

      if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
      if (xmin > xmax) [xmin, xmax] = [xmax, xmin];

      ymin = Math.max(15, Math.min(940, ymin));
      xmin = Math.max(15, Math.min(940, xmin));
      ymax = Math.max(ymin + 60, Math.min(985, ymax));
      xmax = Math.max(xmin + 80, Math.min(985, xmax));

      const rawSeverity = typeof rec.severity === 'string' ? rec.severity.toLowerCase() : '';
      const severity: ArBoundingBox['severity'] =
        rawSeverity === 'critical' || rawSeverity === 'origin' || rawSeverity === 'info'
          ? rawSeverity
          : idx === 0
            ? 'critical'
            : 'origin';

      const label =
        typeof rec.label === 'string' && rec.label.trim().length > 0
          ? rec.label.trim().slice(0, 72)
          : `FAULT REGION #${idx + 1}`;
      const detail =
        typeof rec.detail === 'string' && rec.detail.trim().length > 0
          ? rec.detail.trim()
          : 'Optical fault signature isolated on uploaded visual evidence.';

      normalized.push({
        id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `ar-box-${idx + 1}`,
        label,
        severity,
        box2d: [ymin, xmin, ymax, xmax],
        linkedNodeId:
          typeof rec.linkedNodeId === 'string' && rec.linkedNodeId.trim()
            ? rec.linkedNodeId.trim()
            : severity === 'origin'
              ? options?.fallbackOriginNodeId
              : options?.fallbackCrashNodeId,
        detail,
      });
    });
  }

  if (normalized.length > 0) {
    return normalized;
  }

  // Fallback optical targeting reticles so uploaded visual evidence ALWAYS draws glowing AR reticles
  return [
    {
      id: 'ar-auto-primary',
      label: (options?.fallbackTitle || 'PRIMARY FAULT SIGNATURE').toUpperCase().slice(0, 56),
      severity: 'critical',
      box2d: [220, 140, 560, 860],
      linkedNodeId: options?.fallbackCrashNodeId,
      detail:
        options?.fallbackDetail ||
        'Primary optical diagnostic region isolated across the uploaded failure capture.',
    },
    {
      id: 'ar-auto-telemetry',
      label: 'SECONDARY STATUS / TELEMETRY REGION',
      severity: 'origin',
      box2d: [610, 180, 840, 820],
      linkedNodeId: options?.fallbackOriginNodeId,
      detail:
        'Secondary indicator/context area cross-referenced against the active causal Blast Graph.',
    },
  ];
}

function escapeShellEcho(line: string): string {
  return line.replace(/'/g, "'\\''");
}

function escapePowerShellDoubleQuoted(line: string): string {
  return line.replace(/`/g, '``').replace(/"/g, '`"').replace(/\$/g, '`$');
}

/**
 * Wraps Fix Kit script content into a real, directly runnable executable file
 * (preserving Line-1 shebangs/directives for .sh, .ps1, .py, .bat, valid .sql, and valid git .diff).
 * Automatically upgrades legacy plain-text kits into runnable shell/PowerShell remediation scripts.
 */
export function buildFixKitArtifact(
  c: ForensicCase,
  tierKey: 'emergency' | 'permanent' | 'nuclear'
): { fileName: string; mimeType: string; content: string } {
  const tier = c.fixTiers[tierKey];
  const isWindowsTarget =
    /windows|win11|powershell|registry|nvlddmkm|dxgkrnl|bsod/i.test(
      `${c.domain} ${c.stackBadge} ${c.title} ${tier.downloadKit.fileName}`
    );

  let fileName = sanitizeFileName(
    tier.downloadKit.fileName,
    `${c.caseId.toLowerCase()}-${tierKey}.${isWindowsTarget ? 'ps1' : 'sh'}`
  );
  let ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  const executableExts = new Set(['sh', 'ps1', 'py', 'bat', 'cmd', 'sql', 'diff', 'patch']);
  let rawBody = (tier.downloadKit.content || '').replace(/\r\n/g, '\n').trim();

  // Upgrade non-executable .txt or extensionless files into real runnable scripts
  if (!executableExts.has(ext)) {
    const baseName = fileName.replace(/\.[^.]+$/, '');
    const targetExt = isWindowsTarget ? 'ps1' : 'sh';
    fileName = `${baseName}.${targetExt}`;
    ext = targetExt;

    if (tier.commands && tier.commands.length > 0) {
      rawBody = tier.commands
        .map((cmd) => `# ${cmd.label}\n${cmd.command}`)
        .join('\n\n');
    } else if (rawBody.length > 0) {
      const lines = rawBody.split('\n').filter((l) => l.trim().length > 0);
      if (targetExt === 'ps1') {
        rawBody = [
          `Write-Host "=== AETHER-9 Guided Execution Kit: ${escapePowerShellDoubleQuoted(c.caseId)} ===" -ForegroundColor Cyan`,
          ...lines.map((l) => `Write-Host "${escapePowerShellDoubleQuoted(l)}"`),
          'Write-Host "Verification complete. Check diagnostic probe output above." -ForegroundColor Green',
        ].join('\n');
      } else {
        rawBody = [
          `echo '=== AETHER-9 Guided Execution Kit: ${escapeShellEcho(c.caseId)} ==='`,
          ...lines.map((l) => `echo '${escapeShellEcho(l)}'`),
          `echo 'Verification complete. Confirm expected healthy signal.'`,
        ].join('\n');
      }
    }
  }

  // For unified diff patches, preserve exact `git apply`-compatible patch syntax
  if (ext === 'diff' || ext === 'patch') {
    return {
      fileName,
      mimeType: 'text/x-diff;charset=utf-8',
      content: `${rawBody}\n`,
    };
  }

  const commentPrefix =
    ext === 'sql' ? '--' : ext === 'bat' || ext === 'cmd' ? 'REM' : '#';

  const headerLines = [
    `${commentPrefix} =====================================================================`,
    `${commentPrefix} AETHER-9 FORENSIC FIX KIT | ${c.caseId}`,
    `${commentPrefix} Incident: ${c.title}`,
    `${commentPrefix} Tier: ${tier.title} (${tier.estimatedTime} | Risk: ${tier.riskLevel})`,
    `${commentPrefix} Domain: ${c.domain} (${c.stackBadge})`,
    c.safetyInterlock.triggered
      ? `${commentPrefix} SAFETY WARNING: ${c.safetyInterlock.warningMessage}`
      : `${commentPrefix} Safety Check: Standard non-destructive remediation`,
    c.safetyInterlock.triggered
      ? `${commentPrefix} REQUIRED BACKUP FIRST: ${c.safetyInterlock.requiredBackupFirst}`
      : `${commentPrefix} Verification Signal: ${c.diagnosticProbe.afterSignal}`,
    `${commentPrefix} =====================================================================`,
  ];

  // Preserve Line-1 shebang or PowerShell / Batch directive BEFORE metadata comments
  if (ext === 'sh') {
    const bodyLines = rawBody.split('\n');
    let shebang = '#!/usr/bin/env bash';
    if (bodyLines[0]?.startsWith('#!')) {
      shebang = bodyLines.shift()!;
    }
    const strippedBody = bodyLines.join('\n').trim();
    const hasStrictMode = /set\s+-[a-zA-Z]*e/.test(strippedBody);
    const strictLine = hasStrictMode ? [] : ['set -euo pipefail'];
    return {
      fileName,
      mimeType: 'application/x-sh;charset=utf-8',
      content: [shebang, ...headerLines, '', ...strictLine, strippedBody, ''].join('\n'),
    };
  }

  if (ext === 'ps1') {
    const bodyLines = rawBody.split('\n');
    let requiresLine = '#Requires -Version 5.1';
    if (/^#Requires/i.test(bodyLines[0] ?? '')) {
      requiresLine = bodyLines.shift()!;
    }
    const strippedBody = bodyLines.join('\n').trim();
    const hasErrPref = /\$ErrorActionPreference/.test(strippedBody);
    const errPrefLine = hasErrPref ? [] : ["$ErrorActionPreference = 'Stop'"];
    return {
      fileName,
      mimeType: 'text/x-powershell;charset=utf-8',
      content: [requiresLine, ...headerLines, '', ...errPrefLine, strippedBody, ''].join('\n'),
    };
  }

  if (ext === 'py') {
    const bodyLines = rawBody.split('\n');
    let shebang = '#!/usr/bin/env python3';
    if (bodyLines[0]?.startsWith('#!')) {
      shebang = bodyLines.shift()!;
    }
    const strippedBody = bodyLines.join('\n').trim();
    return {
      fileName,
      mimeType: 'text/x-python;charset=utf-8',
      content: [shebang, ...headerLines, '', strippedBody, ''].join('\n'),
    };
  }

  if (ext === 'bat' || ext === 'cmd') {
    const bodyLines = rawBody.split('\n');
    if (/^@echo\s+off/i.test(bodyLines[0] ?? '')) {
      bodyLines.shift();
    }
    return {
      fileName,
      mimeType: 'application/x-bat;charset=utf-8',
      content: ['@echo off', 'setlocal enabledelayedexpansion', ...headerLines, '', bodyLines.join('\n').trim(), ''].join('\n'),
    };
  }

  // SQL executable script
  return {
    fileName,
    mimeType: 'application/sql;charset=utf-8',
    content: [...headerLines, '', rawBody, ''].join('\n'),
  };
}

/**
 * Generates a full downloadable Markdown forensic dossier.
 */
export function generateDossierMarkdown(c: ForensicCase, depth: AudienceDepth): string {
  const lines: string[] = [
    `# AETHER-9 Forensic Dossier — ${c.caseId}`,
    '',
    `- **Incident:** ${c.title}`,
    `- **Domain / Stack:** ${c.domain} · ${c.stackBadge}`,
    `- **Severity:** ${c.severity} · **Confidence:** ${c.confidence}% · **Est. Fix Time:** ${c.estimatedFixTime}`,
    `- **Status:** ${c.status}`,
    '',
    `## Verdict (${depth.toUpperCase()} View)`,
    c.verdict[depth],
    '',
    `## Origin -> Failure Path`,
    `\`ORIGIN: ${c.telemetryRibbon.origin}\` -> \`PROPAGATION: ${c.telemetryRibbon.propagation}\` -> \`FAILURE: ${c.telemetryRibbon.failure}\``,
    '',
  ];

  if (c.safetyInterlock.triggered) {
    lines.push(
      `> **SAFETY INTERLOCK (${c.safetyInterlock.hazardCategory}):** ${c.safetyInterlock.warningMessage}`,
      `> **Required Backup First:** ${c.safetyInterlock.requiredBackupFirst}`,
      ''
    );
  }

  lines.push(
    '## Expected vs. Actual State',
    `- **Expected:** ${c.expectedReality.summary} (\`${c.expectedReality.technicalProof}\`)`,
    `- **Actual:** ${c.actualReality.summary} (\`${c.actualReality.technicalProof}\`)`,
    '',
    '## Differential Diagnosis',
    ...c.differentialDiagnosis.map(
      (s) => `- **${s.probability}% — ${s.title}**: ${s.rationale} *(Elimination test: ${s.eliminationTest})*`
    ),
    '',
    '## Verification Steps',
    ...c.verificationChecklist.map(
      (st) => `${st.stepNumber}. **${st.title}**: ${depth === 'panic' ? st.panicAction : st.action} — *Success signal: ${st.successSignal}*`
    ),
    '',
    '## Diagnostic Probe',
    '```',
    c.diagnosticProbe.command,
    '```',
    '',
    '## Verified Grounded Sources',
    ...(c.groundedSources.length > 0
      ? c.groundedSources.map((src) => `- [${src.title}](${src.url})`)
      : ['- No external web sources attached.']),
    ''
  );

  return lines.join('\n');
}

/**
 * Generates a crisp GitHub / Jira ready incident ticket.
 */
export function generateTicketText(c: ForensicCase, depth: AudienceDepth): string {
  return [
    `[${c.severity}] ${c.title} (${c.caseId})`,
    '',
    `Domain: ${c.domain} (${c.stackBadge})`,
    `Confidence: ${c.confidence}% | Est. Fix Time: ${c.estimatedFixTime}`,
    '',
    `Root Cause Verdict:`,
    c.verdict[depth],
    '',
    `Causal Chain:`,
    `${c.telemetryRibbon.origin} -> ${c.telemetryRibbon.propagation} -> ${c.telemetryRibbon.failure}`,
    '',
    `Immediate Unblock (Tier 1):`,
    c.fixTiers.emergency.summary[depth],
    '',
    `Permanent Cure (Tier 2):`,
    c.fixTiers.permanent.summary[depth],
    '',
    `Verification Probe:`,
    c.diagnosticProbe.command,
    `Expected Healthy Signal: ${c.diagnosticProbe.afterSignal}`,
  ].join('\n');
}

/**
 * Generates a calm, plain-English shareable summary for non-technical stakeholders.
 */
export function generatePlainEnglishSummary(c: ForensicCase): string {
  return [
    `Incident Update — ${c.title} (${c.caseId})`,
    `Severity: ${c.severity} | Estimated Time to Resolve: ${c.estimatedFixTime}`,
    '',
    `What Happened:`,
    c.verdict.panic,
    '',
    `Executive Summary:`,
    c.verdict.exec,
    '',
    `Next Step:`,
    c.verificationChecklist[0]
      ? `${c.verificationChecklist[0].panicAction} (Confirming: ${c.verificationChecklist[0].successSignal})`
      : c.fixTiers.emergency.summary.panic,
  ].join('\n');
}

/**
 * Filters persisted Case Vault entries by search query, domain filter, and optional status filter.
 */
export function filterVaultCases(
  cases: ForensicCase[],
  query: string,
  domainFilter: string,
  statusFilter: 'ALL' | 'Open' | 'Resolved' = 'ALL'
): ForensicCase[] {
  const q = query.trim().toLowerCase();
  return cases.filter((item) => {
    const domainOk = domainFilter === 'ALL' || item.domain === domainFilter;
    if (!domainOk) return false;
    const statusOk = statusFilter === 'ALL' || item.status === statusFilter;
    if (!statusOk) return false;
    if (!q) return true;
    return (
      item.caseId.toLowerCase().includes(q) ||
      item.title.toLowerCase().includes(q) ||
      item.domain.toLowerCase().includes(q) ||
      item.stackBadge.toLowerCase().includes(q) ||
      item.verdict.engineer.toLowerCase().includes(q) ||
      item.verdict.panic.toLowerCase().includes(q) ||
      item.verdict.exec.toLowerCase().includes(q) ||
      item.telemetryRibbon.origin.toLowerCase().includes(q) ||
      item.telemetryRibbon.failure.toLowerCase().includes(q)
    );
  });
}

/**
 * Generates a deterministic-format unique Case ID like CASE-A9-841F.
 */
export function createCaseId(): string {
  const chars = 'ABCDEF0123456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CASE-A9-${suffix}`;
}

function asStr(val: unknown, fallback: string): string {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
}

function asClampedInt(val: unknown, fallback: number, min = 0, max = 100): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const VALID_DOMAINS: ForensicCase['domain'][] = [
  'OS / Kernel',
  'Hardware / BIOS',
  'Backend / JVM',
  'Mobile / Native',
  'Networking',
  'Cloud / DevOps',
  'Frontend / Web',
  'Automotive / OBD-II',
  'IoT / Appliance',
  'Database / SQL',
  'General Systems',
];

function normalizeFixTier(
  rawTier: unknown,
  tierKey: 'emergency' | 'permanent' | 'nuclear',
  caseId: string
): ForensicCase['fixTiers']['emergency'] {
  const rec = (rawTier && typeof rawTier === 'object' ? rawTier : {}) as Record<string, unknown>;
  const defaults = {
    emergency: { title: '60-Second Emergency Unblock', subtitle: 'Immediate stabilization', time: '2 min', risk: 'Low' as const },
    permanent: { title: 'Permanent Root-Cause Cure', subtitle: 'Structural remediation', time: '15 min', risk: 'Low' as const },
    nuclear: { title: 'Safe Reset / Rollback', subtitle: 'Clean state recovery', time: '10 min', risk: 'Medium' as const },
  }[tierKey];

  const rawSummary = (rec.summary && typeof rec.summary === 'object' ? rec.summary : {}) as Record<string, unknown>;
  const fallbackSummary = asStr(rawSummary.engineer ?? rawSummary.panic, defaults.subtitle);
  const riskRaw = asStr(rec.riskLevel, defaults.risk);
  const riskLevel: 'Low' | 'Medium' | 'High' =
    riskRaw === 'Low' || riskRaw === 'Medium' || riskRaw === 'High' ? riskRaw : defaults.risk;
  const modeRaw = asStr(rec.mode, 'cli');
  const mode: 'code' | 'cli' | 'hardware' =
    modeRaw === 'code' || modeRaw === 'cli' || modeRaw === 'hardware' ? modeRaw : 'cli';

  const commands = Array.isArray(rec.commands)
    ? rec.commands
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          label: asStr(c.label, `Command ${idx + 1}`),
          shell: asStr(c.shell, 'bash'),
          command: asStr(c.command, '# No command provided'),
          rollbackCommand: typeof c.rollbackCommand === 'string' && c.rollbackCommand.trim() ? c.rollbackCommand.trim() : undefined,
        }))
    : undefined;

  const rawDiff = rec.diff && typeof rec.diff === 'object' ? (rec.diff as Record<string, unknown>) : null;
  const diff =
    rawDiff && Array.isArray(rawDiff.lines) && rawDiff.lines.length > 0
      ? {
          filePath: asStr(rawDiff.filePath, 'patch.diff'),
          language: asStr(rawDiff.language, 'text'),
          lines: rawDiff.lines
            .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
            .map((l) => {
              const t = asStr(l.type, 'context');
              return {
                type: (t === 'added' || t === 'removed' ? t : 'context') as 'context' | 'added' | 'removed',
                oldLine: typeof l.oldLine === 'number' ? l.oldLine : undefined,
                newLine: typeof l.newLine === 'number' ? l.newLine : undefined,
                content: typeof l.content === 'string' ? l.content : '',
                annotation: typeof l.annotation === 'string' && l.annotation.trim() ? l.annotation.trim() : undefined,
              };
            }),
        }
      : undefined;

  const rawFixture =
    rec.testFixture && typeof rec.testFixture === 'object'
      ? (rec.testFixture as Record<string, unknown>)
      : null;
  const testFixture =
    rawFixture && typeof rawFixture.code === 'string' && rawFixture.code.trim()
      ? {
          title: asStr(rawFixture.title, 'Regression Test Fixture'),
          framework: asStr(rawFixture.framework, 'Test Suite'),
          fileName: asStr(rawFixture.fileName, 'regression.test.ts'),
          code: rawFixture.code,
        }
      : undefined;

  const rawHw =
    rec.hardwareGuide && typeof rec.hardwareGuide === 'object'
      ? (rec.hardwareGuide as Record<string, unknown>)
      : null;
  const hardwareGuide =
    rawHw && Array.isArray(rawHw.matrix) && rawHw.matrix.length > 0
      ? {
          menuTrail: typeof rawHw.menuTrail === 'string' && rawHw.menuTrail.trim() ? rawHw.menuTrail.trim() : undefined,
          matrix: rawHw.matrix
            .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
            .map((r) => ({
              target: asStr(r.target, 'Component'),
              signalOrState: asStr(r.signalOrState, 'Observed state'),
              meaning: asStr(r.meaning, 'Diagnostic meaning'),
              action: asStr(r.action, 'Inspect component'),
            })),
        }
      : undefined;

  const rawKit = (rec.downloadKit && typeof rec.downloadKit === 'object' ? rec.downloadKit : {}) as Record<string, unknown>;
  const fallbackScript = commands?.[0]?.command || `echo "Review ${defaults.title} steps for ${caseId}"`;

  return {
    id: tierKey,
    title: asStr(rec.title, defaults.title),
    subtitle: asStr(rec.subtitle, defaults.subtitle),
    estimatedTime: asStr(rec.estimatedTime, defaults.time),
    riskLevel,
    mode,
    summary: {
      panic: asStr(rawSummary.panic, fallbackSummary),
      engineer: asStr(rawSummary.engineer, fallbackSummary),
      exec: asStr(rawSummary.exec, fallbackSummary),
    },
    commands: commands && commands.length > 0 ? commands : undefined,
    diff,
    testFixture,
    hardwareGuide,
    downloadKit: {
      fileName: asStr(rawKit.fileName, `${caseId.toLowerCase()}-${tierKey}.sh`),
      mimeType: asStr(rawKit.mimeType, 'text/plain;charset=utf-8'),
      description: asStr(rawKit.description, defaults.subtitle),
      content: typeof rawKit.content === 'string' && rawKit.content.trim() ? rawKit.content : fallbackScript,
    },
  };
}

/**
 * Defensively normalizes any AI-generated or persisted ForensicCase object so partial
 * or slightly malformed JSON can never crash UI rendering.
 */
export function normalizeForensicCase(
  raw: unknown,
  overrides?: Partial<Pick<ForensicCase, 'caseId' | 'createdAt' | 'status' | 'isDemo' | 'groundedSources'>>
): ForensicCase {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const caseId = overrides?.caseId || asStr(rec.caseId, createCaseId());
  const title = asStr(rec.title, 'Diagnosed System Failure');
  const rawDomain = asStr(rec.domain, 'General Systems');
  const domain = VALID_DOMAINS.includes(rawDomain as ForensicCase['domain'])
    ? (rawDomain as ForensicCase['domain'])
    : 'General Systems';
  const rawSev = asStr(rec.severity, 'P1 HIGH').toUpperCase();
  const severity: ForensicCase['severity'] =
    rawSev.includes('P0') || rawSev.includes('CRITICAL')
      ? 'P0 CRITICAL'
      : rawSev.includes('P2') || rawSev.includes('MOD')
        ? 'P2 MODERATE'
        : 'P1 HIGH';

  const rawDna = (rec.errorDna && typeof rec.errorDna === 'object' ? rec.errorDna : {}) as Record<string, unknown>;
  const rawVerdict = (rec.verdict && typeof rec.verdict === 'object' ? rec.verdict : {}) as Record<string, unknown>;
  const verdictFallback = asStr(rawVerdict.engineer ?? rawVerdict.panic, title);
  const rawRibbon = (rec.telemetryRibbon && typeof rec.telemetryRibbon === 'object' ? rec.telemetryRibbon : {}) as Record<string, unknown>;
  const rawSafety = (rec.safetyInterlock && typeof rec.safetyInterlock === 'object' ? rec.safetyInterlock : {}) as Record<string, unknown>;

  const normalizeReality = (rawState: unknown, fallbackTitle: string) => {
    const r = (rawState && typeof rawState === 'object' ? rawState : {}) as Record<string, unknown>;
    const metrics = Array.isArray(r.metrics)
      ? r.metrics
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .map((m) => ({
            label: asStr(m.label, 'Metric'),
            value: asStr(m.value, 'N/A'),
          }))
      : [];
    return {
      title: asStr(r.title, fallbackTitle),
      summary: asStr(r.summary, fallbackTitle),
      technicalProof: asStr(r.technicalProof, 'Telemetry captured in dossier'),
      metrics,
    };
  };

  // Blast Graph normalization + deduplication + valid edge filtering
  const rawGraph = (rec.blastGraph && typeof rec.blastGraph === 'object' ? rec.blastGraph : {}) as Record<string, unknown>;
  const seenNodeIds = new Set<string>();
  const validRoles = new Set(['entry', 'intermediate', 'origin', 'crash', 'noise']);
  const nodes: BlastNode[] = (Array.isArray(rawGraph.nodes) ? rawGraph.nodes : [])
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n, idx) => {
      let id = asStr(n.id, `node-${idx + 1}`);
      if (seenNodeIds.has(id)) id = `${id}-${idx + 1}`;
      seenNodeIds.add(id);
      const roleRaw = asStr(n.role, idx === 0 ? 'entry' : 'intermediate').toLowerCase();
      const role = (validRoles.has(roleRaw) ? roleRaw : 'intermediate') as BlastNode['role'];
      const telemetry = Array.isArray(n.telemetry)
        ? n.telemetry
            .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
            .map((t) => {
              const st = asStr(t.status, 'warn').toLowerCase();
              return {
                key: asStr(t.key, 'Signal'),
                value: asStr(t.value, 'Observed'),
                status: (st === 'ok' || st === 'fail' ? st : 'warn') as 'ok' | 'warn' | 'fail',
              };
            })
        : [];
      return {
        id,
        label: asStr(n.label, `Layer ${idx + 1}`),
        layer: asStr(n.layer, 'System'),
        role,
        summary: asStr(n.summary, 'Captured architectural layer.'),
        telemetry,
        codeOrRegisterSnippet: typeof n.codeOrRegisterSnippet === 'string' ? n.codeOrRegisterSnippet : '',
        latencyDelta: typeof n.latencyDelta === 'string' && n.latencyDelta.trim() ? n.latencyDelta.trim() : undefined,
      };
    });

  if (nodes.length === 0) {
    nodes.push(
      {
        id: 'node-origin',
        label: 'Root Origin',
        layer: domain,
        role: 'origin',
        summary: asStr(rawRibbon.origin, 'Identified root cause layer.'),
        telemetry: [],
        codeOrRegisterSnippet: '',
      },
      {
        id: 'node-crash',
        label: 'Failure Point',
        layer: domain,
        role: 'crash',
        summary: asStr(rawRibbon.failure, 'Observed crash or fault condition.'),
        telemetry: [],
        codeOrRegisterSnippet: '',
      }
    );
  }

  const nodeIdSet = new Set(nodes.map((n) => n.id));
  const edges: BlastEdge[] = (Array.isArray(rawGraph.edges) ? rawGraph.edges : [])
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e, idx) => ({
      id: asStr(e.id, `edge-${idx + 1}`),
      from: asStr(e.from, ''),
      to: asStr(e.to, ''),
      label: typeof e.label === 'string' ? e.label.trim() : '',
      isCriticalPath: e.isCriticalPath !== false,
    }))
    .filter((e) => nodeIdSet.has(e.from) && nodeIdSet.has(e.to) && e.from !== e.to);

  if (edges.length === 0 && nodes.length >= 2) {
    for (let i = 0; i < nodes.length - 1; i++) {
      edges.push({
        id: `edge-auto-${i + 1}`,
        from: nodes[i].id,
        to: nodes[i + 1].id,
        label: 'Propagation',
        isCriticalPath: nodes[i].role !== 'noise' && nodes[i + 1].role !== 'noise',
      });
    }
  }

  const fallbackNodeId = nodes.find((n) => n.role === 'origin')?.id ?? nodes[0].id;
  const crashNodeId = nodes.find((n) => n.role === 'crash')?.id ?? nodes[nodes.length - 1].id;
  const ribbonOrigin = asStr(rawRibbon.origin, 'Root Cause Origin');
  const ribbonPropagation = asStr(rawRibbon.propagation, 'Failure Propagation');
  const ribbonFailure = asStr(rawRibbon.failure, 'Observed Failure');

  let counterfactuals: CounterfactualSwitch[] = (Array.isArray(rec.counterfactuals) ? rec.counterfactuals : [])
    .filter((cf): cf is Record<string, unknown> => Boolean(cf && typeof cf === 'object'))
    .map((cf, idx) => ({
      id: asStr(cf.id, `cf-${idx + 1}`),
      label: asStr(cf.label, `Simulation ${idx + 1}`),
      description: asStr(cf.description, 'Simulated root-cause intervention.'),
      affectedNodeIds: Array.isArray(cf.affectedNodeIds)
        ? cf.affectedNodeIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [fallbackNodeId],
      outcomeStatus: cf.outcomeStatus === 'mitigated' ? 'mitigated' : 'recovered',
      simulatedOutcome: asStr(cf.simulatedOutcome, 'System stabilizes under simulated intervention.'),
      impactDelta: asStr(cf.impactDelta, 'Risk reduced'),
    }));

  const rawTiers = (rec.fixTiers && typeof rec.fixTiers === 'object' ? rec.fixTiers : {}) as Record<string, unknown>;
  const fixTiers = {
    emergency: normalizeFixTier(rawTiers.emergency, 'emergency', caseId),
    permanent: normalizeFixTier(rawTiers.permanent, 'permanent', caseId),
    nuclear: normalizeFixTier(rawTiers.nuclear, 'nuclear', caseId),
  };

  if (counterfactuals.length === 0) {
    counterfactuals = [
      {
        id: 'cf-auto-1',
        label: `Apply ${fixTiers.permanent.title}`,
        description: `Simulate applying structural remediation directly at ${ribbonOrigin}.`,
        affectedNodeIds: Array.from(new Set([fallbackNodeId, crashNodeId])),
        outcomeStatus: 'recovered',
        simulatedOutcome: `${ribbonFailure} clears and causal path stabilizes.`,
        impactDelta: '100% fault elimination',
      },
      {
        id: 'cf-auto-2',
        label: `Apply ${fixTiers.emergency.title}`,
        description: `Simulate immediate containment across ${ribbonPropagation}.`,
        affectedNodeIds: [crashNodeId],
        outcomeStatus: 'mitigated',
        simulatedOutcome: `Immediate impact at ${ribbonFailure} is contained while permanent fix deploys.`,
        impactDelta: '-75% active fault rate',
      },
    ];
  }

  const timeline: ForensicCase['timeline'] = (Array.isArray(rec.timeline) ? rec.timeline : [])
    .filter((ev): ev is Record<string, unknown> => Boolean(ev && typeof ev === 'object'))
    .map((ev, idx) => {
      const sev = asStr(ev.severity, 'info').toLowerCase();
      const rawLink = asStr(ev.linkedNodeId, fallbackNodeId);
      return {
        id: asStr(ev.id, `tl-${idx + 1}`),
        offset: asStr(ev.offset, `+${idx} ms`),
        title: asStr(ev.title, `Event ${idx + 1}`),
        detail: asStr(ev.detail, ''),
        severity: (sev === 'critical' || sev === 'warn' ? sev : 'info') as 'info' | 'warn' | 'critical',
        linkedNodeId: nodeIdSet.has(rawLink) ? rawLink : fallbackNodeId,
      };
    });

  let differentialDiagnosis: DifferentialSuspect[] = (
    Array.isArray(rec.differentialDiagnosis) ? rec.differentialDiagnosis : []
  )
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: asStr(s.id, `suspect-${idx + 1}`),
      title: asStr(s.title, `Suspect #${idx + 1}`),
      probability: asClampedInt(s.probability, idx === 0 ? 70 : 15, 1, 100),
      rationale: asStr(s.rationale, 'Correlated with submitted failure evidence.'),
      eliminationTest: asStr(s.eliminationTest, 'Run the diagnostic probe to confirm or rule out.'),
      ifTrueSignal: asStr(s.ifTrueSignal, 'Observed fault signature repeats under verification.'),
    }));

  if (differentialDiagnosis.length === 0) {
    differentialDiagnosis = [
      {
        id: 'suspect-1',
        title: `Primary Fault in ${ribbonOrigin}`,
        probability: 68,
        rationale: `${verdictFallback} Evidence traces directly from ${ribbonOrigin} through ${ribbonPropagation}.`,
        eliminationTest: `Inspect ${ribbonOrigin} logs/state and apply the Tier 1 verification probe.`,
        ifTrueSignal: `${ribbonFailure} stops reproducing immediately after targeting ${ribbonOrigin}.`,
      },
      {
        id: 'suspect-2',
        title: `Contention or Misconfiguration in ${ribbonPropagation}`,
        probability: 22,
        rationale: `Intermediate layer ${ribbonPropagation} may be amplifying retries, timeouts, or resource saturation.`,
        eliminationTest: `Check saturation, queue depth, and recent config changes in ${ribbonPropagation}.`,
        ifTrueSignal: `Elevated wait queues or saturation telemetry spikes align with ${ribbonFailure}.`,
      },
      {
        id: 'suspect-3',
        title: `External Dependency or Environment Regression (${domain})`,
        probability: 10,
        rationale: `Upstream state drift, dependency latency, or host resource limits can trigger ${ribbonFailure} indirectly.`,
        eliminationTest: `Compare host/runtime telemetry and recent deployment diffs against a known-good baseline.`,
        ifTrueSignal: `Error signature persists even after isolating ${ribbonOrigin} in a clean environment.`,
      },
    ];
  } else {
    const probTotal = differentialDiagnosis.reduce((sum, s) => sum + s.probability, 0);
    if (probTotal !== 100 && probTotal > 0) {
      const normalizedProbs = recalculateSuspects(differentialDiagnosis, []);
      differentialDiagnosis = differentialDiagnosis.map((s, idx) => ({
        ...s,
        probability: normalizedProbs[idx]?.effectiveProbability ?? s.probability,
      }));
    }
  }

  const rawProbe = (rec.diagnosticProbe && typeof rec.diagnosticProbe === 'object' ? rec.diagnosticProbe : {}) as Record<string, unknown>;
  const firstTierCmd =
    fixTiers.emergency.commands?.[0]?.command ||
    fixTiers.permanent.commands?.[0]?.command ||
    '';
  const normalizedProbeCommand = asStr(
    rawProbe.command,
    firstTierCmd && firstTierCmd !== '# No command provided'
      ? firstTierCmd
      : `# Inspect ${ribbonOrigin} telemetry for ${ribbonFailure}`
  );
  const normalizedProbe = {
    title: asStr(rawProbe.title, `${domain} Verification Probe`),
    tool: asStr(rawProbe.tool, fixTiers.emergency.commands?.[0]?.shell || 'shell'),
    command: normalizedProbeCommand,
    beforeSignal: asStr(rawProbe.beforeSignal, `Active fault: ${ribbonFailure}`),
    afterSignal: asStr(rawProbe.afterSignal, `Nominal ${ribbonOrigin} telemetry restored with zero ${ribbonFailure} events`),
  };

  let verificationChecklist: ForensicCase['verificationChecklist'] = (
    Array.isArray(rec.verificationChecklist) ? rec.verificationChecklist : []
  )
    .filter((st): st is Record<string, unknown> => Boolean(st && typeof st === 'object'))
    .map((st, idx) => {
      const action = asStr(st.action, 'Execute remediation step and inspect telemetry.');
      return {
        id: asStr(st.id, `step-${idx + 1}`),
        stepNumber: asClampedInt(st.stepNumber, idx + 1, 1, 99),
        title: asStr(st.title, `Verification Step ${idx + 1}`),
        action,
        panicAction: asStr(st.panicAction, action),
        successSignal: asStr(st.successSignal, 'Error no longer reproduces.'),
      };
    });

  if (verificationChecklist.length === 0) {
    verificationChecklist = [
      {
        id: 'step-1',
        stepNumber: 1,
        title: `Capture Baseline at ${ribbonOrigin}`,
        action: `Run diagnostic probe (${normalizedProbe.command}) to confirm the current failing signature.`,
        panicAction: `Check the current error status before making changes so you can confirm the fix worked.`,
        successSignal: normalizedProbe.beforeSignal,
      },
      {
        id: 'step-2',
        stepNumber: 2,
        title: fixTiers.emergency.title,
        action: fixTiers.emergency.summary.engineer,
        panicAction: fixTiers.emergency.summary.panic,
        successSignal: `Active impact at ${ribbonFailure} drops immediately.`,
      },
      {
        id: 'step-3',
        stepNumber: 3,
        title: fixTiers.permanent.title,
        action: fixTiers.permanent.summary.engineer,
        panicAction: fixTiers.permanent.summary.panic,
        successSignal: `${ribbonOrigin} operates within expected steady-state parameters.`,
      },
      {
        id: 'step-4',
        stepNumber: 4,
        title: 'Confirm Nominal Recovery Signal',
        action: `Re-run the verification probe and monitor ${ribbonPropagation} under normal load.`,
        panicAction: `Test the normal workflow again to make sure the problem does not come back.`,
        successSignal: normalizedProbe.afterSignal,
      },
    ];
  }

  const rawVault = (rec.deepVault && typeof rec.deepVault === 'object' ? rec.deepVault : {}) as Record<string, unknown>;
  const rawImmunity =
    rawVault.permanentImmunityRule && typeof rawVault.permanentImmunityRule === 'object'
      ? (rawVault.permanentImmunityRule as Record<string, unknown>)
      : {};

  const rawSources = overrides?.groundedSources ?? rec.groundedSources;
  const groundedSources: ForensicCase['groundedSources'] = (Array.isArray(rawSources) ? rawSources : [])
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s) => {
      const safeUrl = sanitizeExternalUrl(typeof s.url === 'string' ? s.url : '');
      if (!safeUrl) return null;
      return {
        title: asStr(s.title, safeUrl),
        url: safeUrl,
        sourceType: typeof s.sourceType === 'string' && s.sourceType.trim() ? s.sourceType.trim() : undefined,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const rawVisual =
    rec.visualEvidence && typeof rec.visualEvidence === 'object'
      ? (rec.visualEvidence as Record<string, unknown>)
      : null;
  const visualEvidence =
    rawVisual && typeof rawVisual.imageUrl === 'string' && rawVisual.imageUrl.trim()
      ? {
          imageUrl: rawVisual.imageUrl,
          caption: asStr(rawVisual.caption, 'Visual Evidence'),
          boundingBoxes: normalizeArBoundingBoxes(rawVisual.boundingBoxes, {
            fallbackTitle: title,
            fallbackOriginNodeId: nodes.find((n) => n.role === 'origin')?.id,
            fallbackCrashNodeId: nodes.find((n) => n.role === 'crash')?.id,
          }).map((box) => ({
            ...box,
            linkedNodeId: box.linkedNodeId && nodeIdSet.has(box.linkedNodeId) ? box.linkedNodeId : fallbackNodeId,
          })),
        }
      : undefined;

  const pivots = Array.isArray(rec.pivots)
    ? rec.pivots
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          id: asStr(p.id, `pivot-${idx + 1}`),
          timestamp: asStr(p.timestamp, new Date().toISOString()),
          failedStepTitle: asStr(p.failedStepTitle, 'Previous step'),
          newHypothesis: asStr(p.newHypothesis, 'Alternate root-cause branch'),
          adjustedDiagnosis: asStr(p.adjustedDiagnosis, 'Recalibrated diagnostic guidance.'),
          nextActions: Array.isArray(p.nextActions)
            ? p.nextActions.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
            : typeof p.nextActions === 'string' && p.nextActions.trim()
              ? [p.nextActions.trim()]
              : ['Re-run diagnostic probe and inspect secondary logs.'],
          verificationSignal: asStr(p.verificationSignal, 'Nominal system telemetry restored.'),
        }))
    : undefined;

  return {
    caseId,
    title,
    createdAt: overrides?.createdAt || asStr(rec.createdAt, new Date().toISOString()),
    status: overrides?.status || (rec.status === 'Resolved' ? 'Resolved' : 'Open'),
    isDemo: overrides?.isDemo ?? Boolean(rec.isDemo),
    demoId: typeof rec.demoId === 'string' ? rec.demoId : undefined,
    domain,
    stackBadge: asStr(rec.stackBadge, domain),
    severity,
    confidence: asClampedInt(rec.confidence, 85, 1, 100),
    estimatedFixTime: asStr(rec.estimatedFixTime, '10 min'),
    errorDna: {
      dataLossRisk: asClampedInt(rawDna.dataLossRisk, 20),
      hardwareRisk: asClampedInt(rawDna.hardwareRisk, 10),
      blastRadius: asClampedInt(rawDna.blastRadius, 50),
      fixComplexity: asClampedInt(rawDna.fixComplexity, 40),
    },
    verdict: {
      panic: asStr(rawVerdict.panic, verdictFallback),
      engineer: asStr(rawVerdict.engineer, verdictFallback),
      exec: asStr(rawVerdict.exec, verdictFallback),
    },
    telemetryRibbon: {
      origin: ribbonOrigin,
      propagation: ribbonPropagation,
      failure: ribbonFailure,
    },
    safetyInterlock: {
      triggered: Boolean(rawSafety.triggered),
      hazardCategory: asStr(rawSafety.hazardCategory, 'System Modification'),
      warningMessage: asStr(rawSafety.warningMessage, 'Verify configuration backups before applying changes.'),
      requiredBackupFirst: asStr(rawSafety.requiredBackupFirst, 'Capture current configuration state prior to remediation.'),
    },
    visualEvidence,
    expectedReality: normalizeReality(rec.expectedReality, 'Expected System State'),
    actualReality: normalizeReality(rec.actualReality, 'Actual Failing State'),
    blastGraph: {
      architectureStyle: asStr(rawGraph.architectureStyle, `${domain} Pipeline`),
      nodes,
      edges,
    },
    counterfactuals,
    timeline,
    fixTiers,
    differentialDiagnosis,
    verificationChecklist,
    diagnosticProbe: normalizedProbe,
    groundedSources,
    deepVault: {
      rawEvidenceExtract: asStr(rawVault.rawEvidenceExtract, title),
      evidenceFormat: asStr(rawVault.evidenceFormat, 'Forensic Extract'),
      systemFingerprint: Array.isArray(rawVault.systemFingerprint)
        ? rawVault.systemFingerprint
            .filter((fp): fp is Record<string, unknown> => Boolean(fp && typeof fp === 'object'))
            .map((fp) => ({ label: asStr(fp.label, 'Property'), value: asStr(fp.value, 'Unknown') }))
        : [],
      secondaryDamageWarnings: Array.isArray(rawVault.secondaryDamageWarnings)
        ? rawVault.secondaryDamageWarnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        : [],
      permanentImmunityRule: {
        title: asStr(rawImmunity.title, 'Preventive Guardrail'),
        kind: asStr(rawImmunity.kind, 'Monitoring Rule'),
        ruleContent: asStr(rawImmunity.ruleContent, '# Add alert or automated regression check for this signature.'),
      },
    },
    pivots,
    ruledOutSuspectIds: Array.isArray(rec.ruledOutSuspectIds)
      ? rec.ruledOutSuspectIds.filter((id): id is string => typeof id === 'string')
      : undefined,
    completedStepIds: Array.isArray(rec.completedStepIds)
      ? rec.completedStepIds.filter((id): id is string => typeof id === 'string')
      : undefined,
  };
}

/**
 * Prepares Case Vault entries for localStorage persistence by stripping oversized inline
 * base64 data URIs (>200KB) so high-resolution uploaded screenshots never overflow the
 * browser's ~5MB localStorage quota and silently drop saved case history.
 */
export function prepareVaultCasesForStorage(cases: ForensicCase[], maxEntries = 30): ForensicCase[] {
  const MAX_INLINE_IMAGE_CHARS = 200_000;
  return cases.slice(0, maxEntries).map((item) => {
    const imgUrl = item.visualEvidence?.imageUrl;
    if (imgUrl && imgUrl.startsWith('data:') && imgUrl.length > MAX_INLINE_IMAGE_CHARS) {
      return {
        ...item,
        visualEvidence: undefined,
      };
    }
    return item;
  });
}

export interface EvidenceSignature {
  domain: string;
  label: string;
  matchedToken: string;
}

/**
 * Pure deterministic pre-flight signature detector for the Intake Omnibox.
 * Gives instant local feedback on recognized stop codes, SQL states, OBD-II DTCs,
 * Kubernetes pod failures, JVM exceptions, kernel panics, and hardware faults.
 */
export function detectEvidenceSignatures(rawText: string): EvidenceSignature[] {
  const text = rawText.trim();
  if (text.length < 3) return [];

  const rules: { domain: string; label: string; regex: RegExp }[] = [
    {
      domain: 'OS / Kernel',
      label: 'Windows Stop Code',
      regex: /\b(0x[0-9a-fA-F]{4,8}|VIDEO_TDR_FAILURE|IRQL_NOT_LESS_OR_EQUAL|WHEA_UNCORRECTABLE_ERROR|CRITICAL_PROCESS_DIED|MEMORY_MANAGEMENT|nvlddmkm\.sys|Event ID\s*153)\b/i,
    },
    {
      domain: 'OS / Kernel',
      label: 'Linux Kernel / systemd',
      regex: /\b(Kernel panic|Out of memory: Killed process|oom-killer|segfault at|EXT4-fs error|dmesg|journalctl)\b/i,
    },
    {
      domain: 'Database / SQL',
      label: 'SQL / Lock Fault',
      regex: /\b(40P01|deadlock detected|SQLSTATE\[?[0-9A-Z]{5}\]?|ORA-\d{5}|ERROR 1213|SQLTransientConnectionException|HikariPool)\b/i,
    },
    {
      domain: 'Cloud / DevOps',
      label: 'Kubernetes / Container',
      regex: /\b(CrashLoopBackOff|OOMKilled|ImagePullBackOff|CreateContainerConfigError|Readiness probe failed|exit code 137|kubectl)\b/i,
    },
    {
      domain: 'Backend / JVM',
      label: 'Stack Trace / Exception',
      regex: /\b(NullPointerException|OutOfMemoryError|StackOverflowError|Traceback \(most recent call last\)|panicked at|Segmentation fault)\b/i,
    },
    {
      domain: 'Web / Frontend',
      label: 'Hydration / HTTP Fault',
      regex: /\b(Hydration failed|Text content does not match|502 Bad Gateway|504 Gateway Timeout|ECONNREFUSED|ChunkLoadError|CORS)\b/i,
    },
    {
      domain: 'Mobile / Android',
      label: 'Android / iOS Crash',
      regex: /\b(FATAL EXCEPTION|JNI DETECTED ERROR|SIGSEGV|ANR in|logcat|tombstone|EXC_BAD_ACCESS)\b/i,
    },
    {
      domain: 'Hardware / BIOS',
      label: 'Hardware / POST Code',
      regex: /\b(Q-LED|DRAM LED|VGA LED|BOOT LED|No-POST|beep code|coil whine|ECC error|SMART error|VRM)\b/i,
    },
    {
      domain: 'Networking',
      label: 'Network / DNS / Routing',
      regex: /\b(DNS_PROBE_FINISHED|NXDOMAIN|ERR_CONNECTION_TIMED_OUT|PPPoE|BGP|packet loss|MTU)\b/i,
    },
    {
      domain: 'Automotive / OBD-II',
      label: 'OBD-II DTC',
      regex: /\b([PBCU][0-3][0-9A-F]{3})\b/,
    },
  ];

  const detected: EvidenceSignature[] = [];
  const seenLabels = new Set<string>();

  for (const rule of rules) {
    const match = text.match(rule.regex);
    if (match && !seenLabels.has(rule.label)) {
      seenLabels.add(rule.label);
      detected.push({
        domain: rule.domain,
        label: rule.label,
        matchedToken: match[1] ?? match[0],
      });
      if (detected.length >= 4) break;
    }
  }

  return detected;
}

/**
 * Safely parses an exported Case Vault JSON bundle or single ForensicCase JSON string,
 * normalizing every entry through normalizeForensicCase so malformed external files
 * can never crash the app.
 */
export function parseImportedCasesJson(rawJson: string): ForensicCase[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('File is not valid JSON.');
  }

  let items: unknown[] = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.cases)) {
      items = obj.cases;
    } else if (typeof obj.title === 'string' || typeof obj.caseId === 'string' || obj.verdict) {
      items = [obj];
    }
  }

  const validRecords = items.filter(
    (entry): entry is Record<string, unknown> =>
      Boolean(
        entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          (typeof (entry as Record<string, unknown>).title === 'string' ||
            typeof (entry as Record<string, unknown>).caseId === 'string' ||
            Boolean((entry as Record<string, unknown>).verdict))
      )
  );

  if (validRecords.length === 0) {
    throw new Error('No recognizable AETHER-9 forensic cases found in this JSON file.');
  }

  return validRecords.slice(0, 50).map((rec) => normalizeForensicCase(rec));
}

/**
 * Builds a clean downloadable artifact for a case's Permanent Immunity Rule.
 */
export function buildImmunityRuleArtifact(c: ForensicCase): {
  fileName: string;
  mimeType: string;
  content: string;
} {
  const rule = c.deepVault.permanentImmunityRule;
  const kindLower = `${rule.kind} ${rule.title}`.toLowerCase();

  let ext = 'txt';
  let mimeType = 'text/plain;charset=utf-8';
  if (kindLower.includes('yaml') || kindLower.includes('yml') || kindLower.includes('github') || kindLower.includes('ci') || kindLower.includes('k8s') || kindLower.includes('prometheus') || kindLower.includes('alert')) {
    ext = 'yml';
    mimeType = 'application/x-yaml;charset=utf-8';
  } else if (kindLower.includes('sql') || kindLower.includes('postgres')) {
    ext = 'sql';
    mimeType = 'application/sql;charset=utf-8';
  } else if (kindLower.includes('powershell') || kindLower.includes('ps1') || kindLower.includes('windows')) {
    ext = 'ps1';
    mimeType = 'text/x-powershell;charset=utf-8';
  } else if (kindLower.includes('bash') || kindLower.includes('shell') || kindLower.includes('cron') || kindLower.includes('systemd')) {
    ext = 'sh';
    mimeType = 'application/x-sh;charset=utf-8';
  } else if (kindLower.includes('eslint') || kindLower.includes('ts') || kindLower.includes('js') || kindLower.includes('json')) {
    ext = 'json';
    mimeType = 'application/json;charset=utf-8';
  }

  const slug = sanitizeFileName(`${c.caseId.toLowerCase()}-immunity-rule.${ext}`, `aether9-immunity-rule.${ext}`);
  const commentPrefix = ext === 'sql' ? '--' : ext === 'json' ? '' : '#';
  const content =
    ext === 'json'
      ? rule.ruleContent
      : [
          `${commentPrefix} AETHER-9 Permanent Immunity Rule — ${c.caseId}`,
          `${commentPrefix} Title: ${rule.title}`,
          `${commentPrefix} Kind: ${rule.kind}`,
          '',
          rule.ruleContent,
          '',
        ].join('\n');

  return { fileName: slug, mimeType, content };
}


