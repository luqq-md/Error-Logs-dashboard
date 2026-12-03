import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFixKitArtifact,
  buildImmunityRuleArtifact,
  computeSimulatedBlastGraph,
  detectEvidenceSignatures,
  filterCriticalPath,
  filterVaultCases,
  generateDossierMarkdown,
  generatePlainEnglishSummary,
  generateTicketText,
  normalizeArBoundingBoxes,
  normalizeForensicCase,
  parseImportedCasesJson,
  prepareVaultCasesForStorage,
  recalculateSuspects,
  sanitizeExternalUrl,
  sanitizeFileName,
} from './forensicsLogic';
import { LIVE_DEMOS } from '../data/demos';
import type {
  BlastEdge,
  BlastNode,
  CounterfactualSwitch,
  DifferentialSuspect,
  ForensicCase,
} from '../types/forensics';

const sampleSuspects: DifferentialSuspect[] = [
  {
    id: 's1',
    title: 'Primary Suspect',
    probability: 75,
    rationale: 'Main failure',
    eliminationTest: 'Run test A',
    ifTrueSignal: 'Signal A',
  },
  {
    id: 's2',
    title: 'Secondary Suspect',
    probability: 18,
    rationale: 'Secondary failure',
    eliminationTest: 'Run test B',
    ifTrueSignal: 'Signal B',
  },
  {
    id: 's3',
    title: 'Edge Case Suspect',
    probability: 7,
    rationale: 'Edge case',
    eliminationTest: 'Run test C',
    ifTrueSignal: 'Signal C',
  },
];

test('recalculateSuspects renormalizes probabilities to 100% and promotes next suspect', () => {
  const initial = recalculateSuspects(sampleSuspects, []);
  assert.equal(initial.reduce((s, x) => s + x.effectiveProbability, 0), 100);
  assert.equal(initial[0].isPrimaryActive, true);
  assert.equal(initial[1].isPrimaryActive, false);

  const afterRuleOut = recalculateSuspects(sampleSuspects, ['s1']);
  assert.equal(afterRuleOut[0].isRuledOut, true);
  assert.equal(afterRuleOut[0].effectiveProbability, 0);
  assert.equal(afterRuleOut[1].isPrimaryActive, true);
  assert.equal(afterRuleOut[1].effectiveProbability + afterRuleOut[2].effectiveProbability, 100);
  assert.equal(afterRuleOut[1].effectiveProbability, 72);
  assert.equal(afterRuleOut[2].effectiveProbability, 28);
});

test('recalculateSuspects handles all suspects ruled out gracefully', () => {
  const allOut = recalculateSuspects(sampleSuspects, ['s1', 's2', 's3']);
  assert.ok(allOut.every((s) => s.isRuledOut && s.effectiveProbability === 0 && !s.isPrimaryActive));
});

test('computeSimulatedBlastGraph upgrades crash nodes to recovered or mitigated', () => {
  const nodes: BlastNode[] = [
    { id: 'n1', label: 'PSU', layer: 'Power', role: 'entry', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'n2', label: 'VRM', layer: 'Board', role: 'origin', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'n3', label: 'GPU Driver', layer: 'Kernel', role: 'crash', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
  ];
  const switches: CounterfactualSwitch[] = [
    {
      id: 'sw-mitigate',
      label: 'Raise TDR Delay',
      description: 'Extends timeout',
      affectedNodeIds: ['n3'],
      outcomeStatus: 'mitigated',
      simulatedOutcome: 'Avoids immediate BSOD',
      impactDelta: '-65% crash rate',
    },
    {
      id: 'sw-recover',
      label: 'Dedicated Dual 8-Pin Rails',
      description: 'Eliminates transient rail droop',
      affectedNodeIds: ['n2', 'n3'],
      outcomeStatus: 'recovered',
      simulatedOutcome: 'Full transient stability',
      impactDelta: '100% crash elimination',
    },
  ];

  const base = computeSimulatedBlastGraph(nodes, [], switches);
  assert.equal(base.nodeStatuses.n2, 'origin');
  assert.equal(base.nodeStatuses.n3, 'crash');
  assert.equal(base.recoveredCount, 0);

  const mitigated = computeSimulatedBlastGraph(nodes, ['sw-mitigate'], switches);
  assert.equal(mitigated.nodeStatuses.n3, 'mitigated');
  assert.equal(mitigated.mitigatedCount, 1);

  // Recovered overrides mitigated when both are enabled
  const both = computeSimulatedBlastGraph(nodes, ['sw-mitigate', 'sw-recover'], switches);
  assert.equal(both.nodeStatuses.n2, 'recovered');
  assert.equal(both.nodeStatuses.n3, 'recovered');
  assert.equal(both.recoveredCount, 2);
});

test('filterCriticalPath strips noise nodes while bridging edges across them', () => {
  const nodes: BlastNode[] = [
    { id: 'a', label: 'Browser', layer: 'Client', role: 'entry', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'b', label: 'Proxy Middleware', layer: 'Noise', role: 'noise', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'c', label: 'Hikari Pool', layer: 'JVM', role: 'origin', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'd', label: 'Postgres', layer: 'DB', role: 'crash', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
  ];
  const edges: BlastEdge[] = [
    { id: 'e1', from: 'a', to: 'b', label: 'HTTP', isCriticalPath: true },
    { id: 'e2', from: 'b', to: 'c', label: 'Forward', isCriticalPath: true },
    { id: 'e3', from: 'c', to: 'd', label: 'SQL Lock', isCriticalPath: true },
  ];

  const stripped = filterCriticalPath(nodes, edges, true);
  assert.equal(stripped.hiddenCount, 1);
  assert.deepEqual(
    stripped.nodes.map((n) => n.id),
    ['a', 'c', 'd']
  );
  assert.ok(stripped.edges.some((e) => e.from === 'a' && e.to === 'c'));
  assert.ok(stripped.edges.some((e) => e.from === 'c' && e.to === 'd'));
});

test('sanitizeExternalUrl blocks javascript/data protocols and allows https/http', () => {
  assert.equal(sanitizeExternalUrl('https://learn.microsoft.com/en-us/windows'), 'https://learn.microsoft.com/en-us/windows');
  assert.equal(sanitizeExternalUrl('http://example.com/advisory'), 'http://example.com/advisory');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('not-a-url'), null);
});

test('sanitizeFileName removes unsafe characters and path traversal', () => {
  assert.equal(sanitizeFileName('../../etc/passwd'), 'etc-passwd');
  assert.equal(sanitizeFileName('fix kit (v1).ps1'), 'fix-kit-v1-.ps1');
});

test('export formatters and vault search produce structured outputs', () => {
  const mockCase: ForensicCase = {
    caseId: 'CASE-A9-1234',
    title: 'PostgreSQL Deadlock Cascade',
    createdAt: '2026-11-29T10:00:00Z',
    status: 'Open',
    domain: 'Backend / JVM',
    stackBadge: 'Spring Boot 3.4 · Postgres 16',
    severity: 'P0 CRITICAL',
    confidence: 94,
    estimatedFixTime: '12 min',
    errorDna: { dataLossRisk: 20, hardwareRisk: 0, blastRadius: 85, fixComplexity: 45 },
    verdict: {
      panic: 'Database queries got stuck waiting on each other.',
      engineer: 'PostgreSQL 40P01 deadlock exhausted HikariCP pool threads.',
      exec: 'Checkout API experienced elevated 503s due to lock contention.',
    },
    telemetryRibbon: {
      origin: 'OrderService.java:142',
      propagation: 'HikariCP Pool',
      failure: 'Postgres 40P01 Deadlock',
    },
    safetyInterlock: {
      triggered: true,
      hazardCategory: 'Production Database',
      warningMessage: 'Do not terminate active transactions without snapshot backup.',
      requiredBackupFirst: 'pg_dump --schema-only',
    },
    expectedReality: { title: 'Expected', summary: 'Consistent lock order', technicalProof: 'ORDER BY id ASC', metrics: [] },
    actualReality: { title: 'Actual', summary: 'Inverted lock order', technicalProof: 'ERROR 40P01', metrics: [] },
    blastGraph: { architectureStyle: 'Backend', nodes: [], edges: [] },
    counterfactuals: [],
    timeline: [],
    fixTiers: {
      emergency: {
        id: 'emergency',
        title: 'Emergency Unblock',
        subtitle: 'Terminate blocker',
        estimatedTime: '60s',
        riskLevel: 'Low',
        mode: 'cli',
        summary: { panic: 'Clear stuck queries', engineer: 'Cancel idle-in-tx PIDs', exec: 'Restore checkout SLA' },
        downloadKit: { fileName: 'unblock.sql', mimeType: 'text/plain', description: 'SQL probe', content: 'SELECT 1;' },
      },
      permanent: {
        id: 'permanent',
        title: 'Permanent Cure',
        subtitle: 'Sort lock order',
        estimatedTime: '15m',
        riskLevel: 'Low',
        mode: 'code',
        summary: { panic: 'Fix query order', engineer: 'Canonicalize lock ordering', exec: 'Eliminate recurrence' },
        downloadKit: { fileName: 'fix.diff', mimeType: 'text/plain', description: 'Patch', content: '--- a/file\n+++ b/file\n' },
      },
      nuclear: {
        id: 'nuclear',
        title: 'Clean Rollback',
        subtitle: 'Revert deploy',
        estimatedTime: '3m',
        riskLevel: 'Medium',
        mode: 'cli',
        summary: { panic: 'Undo latest update', engineer: 'Helm rollback release', exec: 'Revert release v42' },
        downloadKit: { fileName: 'rollback.sh', mimeType: 'text/plain', description: 'Rollback', content: 'echo ok' },
      },
    },
    differentialDiagnosis: sampleSuspects,
    verificationChecklist: [
      {
        id: 'v1',
        stepNumber: 1,
        title: 'Inspect locks',
        action: 'Query pg_locks',
        panicAction: 'Check database status',
        successSignal: '0 waiting locks',
      },
    ],
    diagnosticProbe: {
      title: 'Lock Check',
      tool: 'psql',
      command: 'SELECT count(*) FROM pg_locks WHERE NOT granted;',
      beforeSignal: '14 waiting locks',
      afterSignal: '0 waiting locks',
    },
    groundedSources: [{ title: 'PostgreSQL Docs', url: 'https://www.postgresql.org/docs/current/explicit-locking.html' }],
    deepVault: {
      rawEvidenceExtract: 'ERROR: deadlock detected',
      evidenceFormat: 'log',
      systemFingerprint: [],
      secondaryDamageWarnings: [],
      permanentImmunityRule: { title: 'Lint rule', kind: 'CI', ruleContent: 'check locks' },
    },
  };

  const md = generateDossierMarkdown(mockCase, 'engineer');
  assert.ok(md.includes('CASE-A9-1234'));
  assert.ok(md.includes('SAFETY INTERLOCK'));

  const ticket = generateTicketText(mockCase, 'engineer');
  assert.ok(ticket.includes('[P0 CRITICAL]'));

  const plain = generatePlainEnglishSummary(mockCase);
  assert.ok(plain.includes('Database queries got stuck'));

  const sqlKit = buildFixKitArtifact(mockCase, 'emergency');
  assert.ok(sqlKit.content.startsWith('-- ===='));
  assert.ok(sqlKit.content.includes('REQUIRED BACKUP FIRST'));
  assert.equal(sqlKit.mimeType, 'application/sql;charset=utf-8');

  const diffKit = buildFixKitArtifact(mockCase, 'permanent');
  assert.ok(diffKit.content.startsWith('--- a/file'));
  assert.equal(diffKit.mimeType, 'text/x-diff;charset=utf-8');

  const shKit = buildFixKitArtifact(mockCase, 'nuclear');
  assert.ok(shKit.content.startsWith('#!/usr/bin/env bash\n'));
  assert.ok(shKit.content.includes('set -euo pipefail'));
  assert.equal(shKit.mimeType, 'application/x-sh;charset=utf-8');

  // Legacy .txt kit auto-upgrades to real executable .sh script with Line-1 shebang
  const txtCase: ForensicCase = {
    ...mockCase,
    fixTiers: {
      ...mockCase.fixTiers,
      nuclear: {
        ...mockCase.fixTiers.nuclear,
        downloadKit: {
          fileName: 'legacy-checklist.txt',
          mimeType: 'text/plain',
          description: 'Checklist',
          content: 'Step 1: Verify node health\nStep 2: Restart worker',
        },
      },
    },
  };
  const upgradedKit = buildFixKitArtifact(txtCase, 'nuclear');
  assert.equal(upgradedKit.fileName, 'legacy-checklist.sh');
  assert.ok(upgradedKit.content.startsWith('#!/usr/bin/env bash\n'));
  assert.ok(upgradedKit.content.includes('set -euo pipefail'));

  const filtered = filterVaultCases([mockCase], 'deadlock', 'Backend / JVM');
  assert.equal(filtered.length, 1);
  assert.equal(filterVaultCases([mockCase], 'deadlock', 'Networking').length, 0);
});

test('normalizeArBoundingBoxes handles 0..1 floats, inverted bounds, and empty fallback', () => {
  const scaled = normalizeArBoundingBoxes([
    { id: 'b1', label: 'BSOD Code', severity: 'critical', box2d: [0.6, 0.4, 0.2, 0.1], detail: 'Stop 0x116' },
  ]);
  assert.equal(scaled.length, 1);
  assert.deepEqual(scaled[0].box2d, [200, 100, 600, 400]);

  const fallback = normalizeArBoundingBoxes([], {
    fallbackTitle: 'Uploaded Kernel Panic',
    fallbackOriginNodeId: 'n-origin',
    fallbackCrashNodeId: 'n-crash',
  });
  assert.equal(fallback.length, 2);
  assert.equal(fallback[0].severity, 'critical');
  assert.equal(fallback[0].linkedNodeId, 'n-crash');
  assert.equal(fallback[1].linkedNodeId, 'n-origin');
});

test('computeSimulatedBlastGraph matches case-insensitive IDs and falls back on unmatched AI IDs', () => {
  const nodes: BlastNode[] = [
    { id: 'Node-Origin', label: 'Origin', layer: 'L1', role: 'origin', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
    { id: 'Node-Crash', label: 'Crash', layer: 'L2', role: 'crash', summary: '', telemetry: [], codeOrRegisterSnippet: '' },
  ];
  const switches: CounterfactualSwitch[] = [
    {
      id: 'sw1',
      label: 'Case-insensitive fix',
      description: 'desc',
      affectedNodeIds: ['node-crash'],
      outcomeStatus: 'recovered',
      simulatedOutcome: 'Fixed',
      impactDelta: '100%',
    },
    {
      id: 'sw2',
      label: 'Unmatched ID fallback',
      description: 'desc',
      affectedNodeIds: ['nonexistent-node'],
      outcomeStatus: 'mitigated',
      simulatedOutcome: 'Mitigated',
      impactDelta: '70%',
    },
  ];

  const r1 = computeSimulatedBlastGraph(nodes, ['sw1'], switches);
  assert.equal(r1.nodeStatuses['Node-Crash'], 'recovered');

  const r2 = computeSimulatedBlastGraph(nodes, ['sw2'], switches);
  assert.equal(r2.nodeStatuses['Node-Origin'], 'mitigated');
  assert.equal(r2.nodeStatuses['Node-Crash'], 'mitigated');
});

test('normalizeForensicCase safely heals empty, partial, or malformed AI payloads', () => {
  const healed = normalizeForensicCase(
    {
      title: 'Partial Kernel Fault',
      confidence: 180,
      errorDna: { dataLossRisk: -20, hardwareRisk: 999, blastRadius: 'bad', fixComplexity: 42.6 },
      blastGraph: {
        nodes: [
          { id: 'dup', label: 'Node A', role: 'origin' },
          { id: 'dup', label: 'Node B', role: 'crash' },
        ],
        edges: [
          { id: 'e-valid', from: 'dup', to: 'dup-2', label: 'Flows' },
          { id: 'e-broken', from: 'dup', to: 'ghost-node', label: 'Broken' },
          { id: 'e-self', from: 'dup', to: 'dup', label: 'Self loop' },
        ],
      },
      groundedSources: [
        { title: 'Safe Ref', url: 'https://kernel.org/doc' },
        { title: 'XSS Ref', url: 'javascript:alert(1)' },
      ],
      visualEvidence: {
        imageUrl: '/src/assets/images/demo_bsod_screen_1795957743638.jpg',
        boundingBoxes: [
          { id: 'b1', label: 'Fault', severity: 'critical', box2d: [100, 100, 300, 400], linkedNodeId: 'non-existent' },
        ],
      },
      pivots: [
        {
          id: 'p1',
          failedStepTitle: 'Restart service',
          newHypothesis: 'Memory pressure',
          adjustedDiagnosis: 'Inspect cgroup limits',
          nextActions: 'Run kubectl describe pod',
        },
      ],
    },
    { caseId: 'CASE-A9-HEAL', status: 'Open' }
  );

  assert.equal(healed.caseId, 'CASE-A9-HEAL');
  assert.equal(healed.confidence, 100);
  assert.equal(healed.errorDna.dataLossRisk, 0);
  assert.equal(healed.errorDna.hardwareRisk, 100);
  assert.equal(healed.errorDna.blastRadius, 50);
  assert.equal(healed.errorDna.fixComplexity, 43);

  // Deduplicated node IDs & pruned invalid/self edges
  assert.deepEqual(
    healed.blastGraph.nodes.map((n) => n.id),
    ['dup', 'dup-2']
  );
  assert.equal(healed.blastGraph.edges.length, 1);
  assert.equal(healed.blastGraph.edges[0].id, 'e-valid');

  // Safe URLs only
  assert.equal(healed.groundedSources.length, 1);
  assert.equal(healed.groundedSources[0].url, 'https://kernel.org/doc');

  // Visual AR linkedNodeId repaired to valid fallback node
  assert.equal(healed.visualEvidence?.boundingBoxes[0].linkedNodeId, 'dup');

  // String pivot nextActions normalized into array
  assert.deepEqual(healed.pivots?.[0].nextActions, ['Run kubectl describe pod']);

  // Empty object produces fully valid default ForensicCase without throwing
  const emptyHealed = normalizeForensicCase(null);
  assert.ok(emptyHealed.caseId.startsWith('CASE-A9-'));
  assert.ok(emptyHealed.blastGraph.nodes.length >= 2);
  assert.ok(emptyHealed.blastGraph.edges.length >= 1);
  assert.ok(emptyHealed.fixTiers.emergency.downloadKit.content.length > 0);
});

test('prepareVaultCasesForStorage strips >200KB inline data URIs while preserving asset paths and small images', () => {
  const base = normalizeForensicCase({ caseId: 'CASE-A9-ST1', title: 'Static Asset Case' });
  const staticCase: ForensicCase = {
    ...base,
    visualEvidence: {
      imageUrl: '/src/assets/images/demo_bsod_screen_1795957743638.jpg',
      caption: 'Static asset',
      boundingBoxes: [],
    },
  };
  const smallInlineCase: ForensicCase = {
    ...base,
    caseId: 'CASE-A9-ST2',
    visualEvidence: {
      imageUrl: 'data:image/png;base64,' + 'A'.repeat(2048),
      caption: 'Small inline image',
      boundingBoxes: [],
    },
  };
  const hugeInlineCase: ForensicCase = {
    ...base,
    caseId: 'CASE-A9-ST3',
    visualEvidence: {
      imageUrl: 'data:image/png;base64,' + 'B'.repeat(250_000),
      caption: 'Huge 4K screenshot',
      boundingBoxes: [],
    },
  };

  const prepared = prepareVaultCasesForStorage([staticCase, smallInlineCase, hugeInlineCase], 2);
  assert.equal(prepared.length, 2);
  assert.equal(prepared[0].visualEvidence?.imageUrl, staticCase.visualEvidence?.imageUrl);
  assert.equal(prepared[1].visualEvidence?.imageUrl, smallInlineCase.visualEvidence?.imageUrl);

  const preparedAll = prepareVaultCasesForStorage([staticCase, smallInlineCase, hugeInlineCase], 10);
  assert.equal(preparedAll.length, 3);
  assert.equal(preparedAll[2].visualEvidence, undefined);
});

test('filterVaultCases searches across plain-English panic/exec verdicts and telemetry ribbon fields', () => {
  const c1 = normalizeForensicCase({
    caseId: 'CASE-A9-SRCH',
    title: 'Opaque Code 0x116',
    domain: 'OS / Kernel',
    verdict: {
      panic: 'Your graphics card briefly lost power while gaming.',
      engineer: 'WDDM TDR timeout in nvlddmkm.sys.',
      exec: 'Workstation display stability impacted by PSU rail drop.',
    },
    telemetryRibbon: {
      origin: 'ATX12V Single Daisy-Chain Cable',
      propagation: 'GPU VRM Rail',
      failure: 'VIDEO_TDR_FAILURE 0x116',
    },
  });

  assert.equal(filterVaultCases([c1], 'briefly lost power', 'ALL').length, 1);
  assert.equal(filterVaultCases([c1], 'workstation display stability', 'ALL').length, 1);
  assert.equal(filterVaultCases([c1], 'daisy-chain cable', 'ALL').length, 1);
  assert.equal(filterVaultCases([c1], 'video_tdr_failure', 'ALL').length, 1);
  assert.equal(filterVaultCases([c1], 'unrelated term', 'ALL').length, 0);
});

test('all 8 LIVE_DEMOS satisfy complete graph, AR reticle, probability, source, and executable fix kit integrity', () => {
  assert.equal(LIVE_DEMOS.length, 8);

  for (const demo of LIVE_DEMOS) {
    const c = demo.dossier;
    const nodeIds = new Set(c.blastGraph.nodes.map((n) => n.id));
    assert.ok(nodeIds.size >= 3, `${demo.id}: expected at least 3 blast graph nodes`);
    assert.equal(nodeIds.size, c.blastGraph.nodes.length, `${demo.id}: duplicate blast graph node IDs`);

    for (const edge of c.blastGraph.edges) {
      assert.ok(nodeIds.has(edge.from), `${demo.id}: edge ${edge.id} has invalid from=${edge.from}`);
      assert.ok(nodeIds.has(edge.to), `${demo.id}: edge ${edge.id} has invalid to=${edge.to}`);
      assert.notEqual(edge.from, edge.to, `${demo.id}: edge ${edge.id} is a self-loop`);
    }

    for (const cf of c.counterfactuals) {
      assert.ok(cf.affectedNodeIds.length > 0, `${demo.id}: counterfactual ${cf.id} has no affectedNodeIds`);
      for (const nid of cf.affectedNodeIds) {
        assert.ok(nodeIds.has(nid), `${demo.id}: counterfactual ${cf.id} references invalid node ${nid}`);
      }
    }

    for (const ev of c.timeline) {
      assert.ok(nodeIds.has(ev.linkedNodeId), `${demo.id}: timeline ${ev.id} references invalid node ${ev.linkedNodeId}`);
    }

    if (c.visualEvidence) {
      assert.ok(c.visualEvidence.boundingBoxes.length > 0, `${demo.id}: visualEvidence missing boundingBoxes`);
      for (const box of c.visualEvidence.boundingBoxes) {
        const [ymin, xmin, ymax, xmax] = box.box2d;
        assert.ok(ymin >= 0 && xmin >= 0 && ymax <= 1000 && xmax <= 1000, `${demo.id}: box ${box.id} out of 0..1000 bounds`);
        assert.ok(ymin < ymax && xmin < xmax, `${demo.id}: box ${box.id} inverted coordinates`);
        if (box.linkedNodeId) {
          assert.ok(nodeIds.has(box.linkedNodeId), `${demo.id}: AR box ${box.id} links to missing node ${box.linkedNodeId}`);
        }
      }
    }

    const probSum = c.differentialDiagnosis.reduce((sum, s) => sum + s.probability, 0);
    assert.equal(probSum, 100, `${demo.id}: differentialDiagnosis probabilities sum to ${probSum}, expected 100`);

    for (const src of c.groundedSources) {
      assert.ok(sanitizeExternalUrl(src.url) !== null, `${demo.id}: unsafe grounded source URL ${src.url}`);
    }

    for (const tierId of ['emergency', 'permanent', 'nuclear'] as const) {
      const kit = buildFixKitArtifact(c, tierId);
      assert.ok(kit.fileName.length > 0 && !kit.fileName.endsWith('.txt'), `${demo.id}/${tierId}: non-executable filename ${kit.fileName}`);
      assert.ok(kit.content.trim().length > 20, `${demo.id}/${tierId}: fix kit content unexpectedly short`);
    }

    // Round-trip safety check through normalizeForensicCase
    const roundTripped = normalizeForensicCase(c);
    assert.equal(roundTripped.caseId, c.caseId);
    assert.equal(roundTripped.blastGraph.nodes.length, c.blastGraph.nodes.length);
  }
});

test('detectEvidenceSignatures identifies multi-domain fault signatures cleanly', () => {
  assert.deepEqual(detectEvidenceSignatures(''), []);
  assert.deepEqual(detectEvidenceSignatures('hi'), []);

  const bsod = detectEvidenceSignatures('Windows Bugcheck 0x00000116 VIDEO_TDR_FAILURE in nvlddmkm.sys');
  assert.ok(bsod.some((s) => s.label === 'Windows Stop Code'));

  const multi = detectEvidenceSignatures(
    'ERROR 40P01 deadlock detected + kubectl CrashLoopBackOff + OBD-II P0171 Bank 1 Lean + Q-LED DRAM'
  );
  assert.ok(multi.length >= 3 && multi.length <= 4);
  assert.ok(multi.some((s) => s.label.includes('SQL')));
  assert.ok(multi.some((s) => s.label.includes('Kubernetes')));
  assert.ok(multi.some((s) => s.label.includes('OBD-II')));
});

test('parseImportedCasesJson supports single case, Vault bundle, array, and rejects invalid inputs', () => {
  const sample = LIVE_DEMOS[0].dossier;

  const fromSingle = parseImportedCasesJson(JSON.stringify(sample));
  assert.equal(fromSingle.length, 1);
  assert.equal(fromSingle[0].caseId, sample.caseId);

  const fromBundle = parseImportedCasesJson(
    JSON.stringify({ format: 'aether-9-vault-v1', cases: [LIVE_DEMOS[0].dossier, LIVE_DEMOS[1].dossier] })
  );
  assert.equal(fromBundle.length, 2);
  assert.equal(fromBundle[1].caseId, LIVE_DEMOS[1].dossier.caseId);

  const fromArray = parseImportedCasesJson(JSON.stringify([LIVE_DEMOS[2].dossier]));
  assert.equal(fromArray.length, 1);
  assert.equal(fromArray[0].caseId, LIVE_DEMOS[2].dossier.caseId);

  assert.throws(() => parseImportedCasesJson('{bad json'), /not valid JSON/i);
  assert.throws(() => parseImportedCasesJson(JSON.stringify({ hello: 'world' })), /No recognizable/i);
  assert.throws(() => parseImportedCasesJson(JSON.stringify({ cases: [] })), /No recognizable|No valid/i);
});

test('buildImmunityRuleArtifact emits domain-appropriate extensions and content', () => {
  const base = normalizeForensicCase({
    caseId: 'CASE-A9-RULE',
    title: 'Deadlock Immunity',
    deepVault: {
      rawEvidenceExtract: '',
      evidenceFormat: 'log',
      systemFingerprint: [],
      secondaryDamageWarnings: [],
      permanentImmunityRule: {
        title: 'CI Lock Order Lint',
        kind: 'GitHub Actions YAML',
        ruleContent: 'name: check-locks\non: [push]',
      },
    },
  });
  const yamlRule = buildImmunityRuleArtifact(base);
  assert.ok(yamlRule.fileName.endsWith('.yml'));
  assert.ok(yamlRule.content.includes('AETHER-9 Permanent Immunity Rule'));
  assert.ok(yamlRule.content.includes('name: check-locks'));

  const sqlCase = {
    ...base,
    deepVault: {
      ...base.deepVault,
      permanentImmunityRule: {
        title: 'Postgres Lock Timeout Guard',
        kind: 'SQL Policy',
        ruleContent: "ALTER DATABASE prod SET lock_timeout = '3s';",
      },
    },
  };
  const sqlRule = buildImmunityRuleArtifact(sqlCase);
  assert.ok(sqlRule.fileName.endsWith('.sql'));
  assert.ok(sqlRule.content.startsWith('-- '));

  const jsonCase = {
    ...base,
    deepVault: {
      ...base.deepVault,
      permanentImmunityRule: {
        title: 'ESLint Guard',
        kind: 'JSON Policy',
        ruleContent: '{"rules":{"no-eval":"error"}}',
      },
    },
  };
  const jsonRule = buildImmunityRuleArtifact(jsonCase);
  assert.ok(jsonRule.fileName.endsWith('.json'));
  assert.equal(jsonRule.content, '{"rules":{"no-eval":"error"}}');
});

test('filterVaultCases filters accurately by Open and Resolved status alongside query and domain', () => {
  const openCase = normalizeForensicCase({
    caseId: 'CASE-A9-OPEN',
    title: 'Active Outage',
    domain: 'Backend / JVM',
    status: 'Open',
  });
  const resolvedCase = normalizeForensicCase({
    caseId: 'CASE-A9-RES',
    title: 'Fixed Outage',
    domain: 'Backend / JVM',
    status: 'Resolved',
  });

  assert.equal(filterVaultCases([openCase, resolvedCase], '', 'ALL', 'ALL').length, 2);
  assert.deepEqual(
    filterVaultCases([openCase, resolvedCase], '', 'ALL', 'Open').map((c) => c.caseId),
    ['CASE-A9-OPEN']
  );
  assert.deepEqual(
    filterVaultCases([openCase, resolvedCase], '', 'ALL', 'Resolved').map((c) => c.caseId),
    ['CASE-A9-RES']
  );
  assert.equal(filterVaultCases([openCase, resolvedCase], 'Fixed', 'Backend / JVM', 'Open').length, 0);
  assert.equal(filterVaultCases([openCase, resolvedCase], 'Fixed', 'Backend / JVM', 'Resolved').length, 1);
});

test('normalizeForensicCase synthesizes non-empty suspects (summing to 100), checklist steps, counterfactuals, and probe from partial AI output', () => {
  const sparse = normalizeForensicCase({
    title: 'PostgreSQL Deadlock on checkout_orders',
    domain: 'Database / SQL',
    verdict: {
      panic: 'Two checkout updates blocked each other.',
      engineer: 'Inverted row lock order triggered SQLSTATE 40P01.',
      exec: 'Checkout requests stalled due to DB lock contention.',
    },
    telemetryRibbon: {
      origin: 'OrderService.updateOrder',
      propagation: 'PostgreSQL Row Locks',
      failure: 'SQLSTATE 40P01 deadlock detected',
    },
    fixTiers: {
      emergency: {
        id: 'emergency',
        title: 'Terminate Blocking PID',
        subtitle: 'Clear active deadlock waiter',
        estimatedTime: '60s',
        riskLevel: 'Low',
        mode: 'cli',
        summary: { panic: 'Clear stuck query', engineer: 'Inspect pg_locks and terminate blocker', exec: 'Unblock checkout' },
        commands: [
          {
            label: 'Check waiting locks',
            shell: 'psql',
            command: 'SELECT pid, state, query FROM pg_stat_activity WHERE wait_event_type = \'Lock\';',
          },
        ],
        downloadKit: { fileName: 'unblock.sql', mimeType: 'application/sql', description: 'SQL unblock', content: 'SELECT 1;' },
      },
    },
    differentialDiagnosis: [],
    verificationChecklist: [],
    counterfactuals: [],
    diagnosticProbe: {},
  });

  assert.equal(sparse.differentialDiagnosis.length, 3);
  assert.equal(
    sparse.differentialDiagnosis.reduce((sum, s) => sum + s.probability, 0),
    100
  );
  assert.ok(sparse.differentialDiagnosis[0].title.includes('OrderService.updateOrder'));
  assert.ok(sparse.verificationChecklist.length >= 4);
  assert.ok(sparse.counterfactuals.length >= 2);
  assert.ok(sparse.diagnosticProbe.command.includes('pg_stat_activity'));

  // Also normalizes non-100 probability sums when AI returns rough numbers
  const roughProbs = normalizeForensicCase({
    title: 'Rough Probabilities',
    differentialDiagnosis: [
      { id: 's1', title: 'Cause A', probability: 50 },
      { id: 's2', title: 'Cause B', probability: 25 },
      { id: 's3', title: 'Cause C', probability: 5 },
    ],
  });
  assert.equal(
    roughProbs.differentialDiagnosis.reduce((sum, s) => sum + s.probability, 0),
    100
  );
});



