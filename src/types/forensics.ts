export type AudienceDepth = 'panic' | 'engineer' | 'exec';

export type SeverityLevel = 'P0 CRITICAL' | 'P1 HIGH' | 'P2 MODERATE';

export type ForensicDomain =
  | 'OS / Kernel'
  | 'Hardware / BIOS'
  | 'Backend / JVM'
  | 'Mobile / Native'
  | 'Networking'
  | 'Cloud / DevOps'
  | 'Frontend / Web'
  | 'Automotive / OBD-II'
  | 'IoT / Appliance'
  | 'Database / SQL'
  | 'General Systems';

export type BlastNodeRole = 'entry' | 'intermediate' | 'origin' | 'crash' | 'noise';

export type SimulatedNodeStatus =
  | 'normal'
  | 'origin'
  | 'crash'
  | 'recovered'
  | 'mitigated';

export interface ErrorDnaScores {
  dataLossRisk: number;
  hardwareRisk: number;
  blastRadius: number;
  fixComplexity: number;
}

export interface AudienceVariantText {
  panic: string;
  engineer: string;
  exec: string;
}

export interface SafetyInterlock {
  triggered: boolean;
  hazardCategory: string;
  warningMessage: string;
  requiredBackupFirst: string;
}

export interface ArBoundingBox {
  id: string;
  label: string;
  severity: 'critical' | 'origin' | 'info';
  /** Normalized coordinates [ymin, xmin, ymax, xmax] on 0..1000 scale */
  box2d: [number, number, number, number];
  linkedNodeId?: string;
  detail: string;
}

export interface RealityState {
  title: string;
  summary: string;
  technicalProof: string;
  metrics: { label: string; value: string }[];
}

export interface BlastNode {
  id: string;
  label: string;
  layer: string;
  role: BlastNodeRole;
  summary: string;
  telemetry: {
    key: string;
    value: string;
    status?: 'ok' | 'warn' | 'fail';
  }[];
  codeOrRegisterSnippet: string;
  latencyDelta?: string;
}

export interface BlastEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  isCriticalPath: boolean;
}

export interface CounterfactualSwitch {
  id: string;
  label: string;
  description: string;
  affectedNodeIds: string[];
  outcomeStatus: 'recovered' | 'mitigated';
  simulatedOutcome: string;
  impactDelta: string;
}

export interface TimelineEvent {
  id: string;
  offset: string;
  title: string;
  detail: string;
  severity: 'info' | 'warn' | 'critical';
  linkedNodeId: string;
}

export interface DiffLine {
  type: 'context' | 'removed' | 'added';
  oldLine?: number;
  newLine?: number;
  content: string;
  annotation?: string;
}

export interface HardwareStepRow {
  target: string;
  signalOrState: string;
  meaning: string;
  action: string;
}

export interface FixTierArtifact {
  id: 'emergency' | 'permanent' | 'nuclear';
  title: string;
  subtitle: string;
  estimatedTime: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  mode: 'code' | 'cli' | 'hardware';
  summary: AudienceVariantText;
  commands?: {
    label: string;
    shell: string;
    command: string;
    rollbackCommand?: string;
  }[];
  diff?: {
    filePath: string;
    language: string;
    lines: DiffLine[];
  };
  testFixture?: {
    title: string;
    framework: string;
    fileName: string;
    code: string;
  };
  hardwareGuide?: {
    menuTrail?: string;
    matrix: HardwareStepRow[];
  };
  downloadKit: {
    fileName: string;
    mimeType: string;
    description: string;
    content: string;
  };
}

export interface DifferentialSuspect {
  id: string;
  title: string;
  probability: number;
  rationale: string;
  eliminationTest: string;
  ifTrueSignal: string;
}

export interface VerificationStep {
  id: string;
  stepNumber: number;
  title: string;
  action: string;
  panicAction: string;
  successSignal: string;
  completed?: boolean;
}

export interface PivotResolution {
  id: string;
  timestamp: string;
  failedStepTitle: string;
  newHypothesis: string;
  adjustedDiagnosis: string;
  nextActions: string[];
  verificationSignal: string;
}

export interface GroundedSource {
  title: string;
  url: string;
  sourceType?: string;
}

export interface DeepForensicsVaultData {
  rawEvidenceExtract: string;
  evidenceFormat: string;
  systemFingerprint: { label: string; value: string }[];
  secondaryDamageWarnings: string[];
  permanentImmunityRule: {
    title: string;
    kind: string;
    ruleContent: string;
  };
}

export interface ForensicCase {
  caseId: string;
  title: string;
  createdAt: string;
  status: 'Open' | 'Resolved';
  isDemo?: boolean;
  demoId?: string;
  domain: ForensicDomain;
  stackBadge: string;
  severity: SeverityLevel;
  confidence: number;
  estimatedFixTime: string;
  errorDna: ErrorDnaScores;
  verdict: AudienceVariantText;
  telemetryRibbon: {
    origin: string;
    propagation: string;
    failure: string;
  };
  safetyInterlock: SafetyInterlock;
  visualEvidence?: {
    imageUrl: string;
    caption: string;
    boundingBoxes: ArBoundingBox[];
  };
  expectedReality: RealityState;
  actualReality: RealityState;
  blastGraph: {
    architectureStyle: string;
    nodes: BlastNode[];
    edges: BlastEdge[];
  };
  counterfactuals: CounterfactualSwitch[];
  timeline: TimelineEvent[];
  fixTiers: {
    emergency: FixTierArtifact;
    permanent: FixTierArtifact;
    nuclear: FixTierArtifact;
  };
  differentialDiagnosis: DifferentialSuspect[];
  verificationChecklist: VerificationStep[];
  diagnosticProbe: {
    title: string;
    tool: string;
    command: string;
    beforeSignal: string;
    afterSignal: string;
  };
  groundedSources: GroundedSource[];
  deepVault: DeepForensicsVaultData;
  pivots?: PivotResolution[];
  ruledOutSuspectIds?: string[];
  completedStepIds?: string[];
}

export interface IntakeAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'audio' | 'video' | 'file';
  /** Base64 payload without data URI prefix for server upload */
  base64Data: string;
  /** Object or data URL for local preview */
  previewUrl?: string;
  /** Optional text extract for log/code files */
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: GroundedSource[];
}

export interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'warn' | 'error';
  message: string;
}
