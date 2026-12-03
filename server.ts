import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { normalizeForensicCase } from './src/utils/forensicsLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TEXT_MODEL = 'llama-3.3-70b-versatile';
const GROQ_FAST_MODEL = 'llama-3.1-8b-instant';
const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
const GROQ_VISION_FALLBACK_MODEL = 'meta-llama/llama-4-maverick-17b-128e-instruct';

const ALLOWED_MIME_PREFIXES = [
  'image/',
  'audio/',
  'video/',
  'text/',
  'application/pdf',
  'application/json',
  'application/xml',
];

const MAX_ATTACHMENTS = 5;
const MAX_SINGLE_BASE64_CHARS = 18_000_000; // ~13.5 MB decoded
const MAX_TEXT_CHARS = 60_000;

function normalizeSecretValue(raw: string | undefined, placeholder: string): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!cleaned || cleaned === placeholder) return null;
  return cleaned;
}

function getGroqApiKey(): string | null {
  return normalizeSecretValue(process.env.GROQ_API_KEY, 'MY_GROQ_API_KEY');
}

function getGeminiApiKey(): string | null {
  return normalizeSecretValue(process.env.GEMINI_API_KEY, 'MY_GEMINI_API_KEY');
}

function getAiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().trim();
  return ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function extractGroundedSources(response: unknown): { title: string; url: string; sourceType: string }[] {
  const resp = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = resp?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const results: { title: string; url: string; sourceType: string }[] = [];

  for (const chunk of chunks) {
    const safeUrl = sanitizeHttpUrl(chunk?.web?.uri);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    const title =
      typeof chunk?.web?.title === 'string' && chunk.web.title.trim().length > 0
        ? chunk.web.title.trim()
        : new URL(safeUrl).hostname;
    results.push({
      title,
      url: safeUrl,
      sourceType: 'Google Search Grounding',
    });
  }
  return results.slice(0, 8);
}

function parseJsonRobust(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Strip markdown fences if present
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      return JSON.parse(fenceMatch[1].trim()) as Record<string, unknown>;
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error('Model returned malformed JSON payload.');
  }
}

const audienceVariantSchema = {
  type: Type.OBJECT,
  properties: {
    panic: { type: Type.STRING, description: 'Calm, zero-jargon plain English explanation.' },
    engineer: { type: Type.STRING, description: 'Deep technical root-cause precision with syscalls, symbols, registers, or config keys.' },
    exec: { type: Type.STRING, description: 'Concise executive impact, root summary, and ETA update.' },
  },
  required: ['panic', 'engineer', 'exec'],
};

const fixTierSchema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING, description: 'emergency | permanent | nuclear' },
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    estimatedTime: { type: Type.STRING },
    riskLevel: { type: Type.STRING, description: 'Low | Medium | High' },
    mode: { type: Type.STRING, description: 'code | cli | hardware' },
    summary: audienceVariantSchema,
    commands: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          shell: { type: Type.STRING },
          command: { type: Type.STRING },
          rollbackCommand: { type: Type.STRING },
        },
        required: ['label', 'shell', 'command'],
      },
    },
    diff: {
      type: Type.OBJECT,
      properties: {
        filePath: { type: Type.STRING },
        language: { type: Type.STRING },
        lines: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, description: 'context | removed | added' },
              oldLine: { type: Type.INTEGER },
              newLine: { type: Type.INTEGER },
              content: { type: Type.STRING },
              annotation: { type: Type.STRING },
            },
            required: ['type', 'content'],
          },
        },
      },
      required: ['filePath', 'language', 'lines'],
    },
    testFixture: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        framework: { type: Type.STRING },
        fileName: { type: Type.STRING },
        code: { type: Type.STRING },
      },
      required: ['title', 'framework', 'fileName', 'code'],
    },
    hardwareGuide: {
      type: Type.OBJECT,
      properties: {
        menuTrail: { type: Type.STRING },
        matrix: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              target: { type: Type.STRING },
              signalOrState: { type: Type.STRING },
              meaning: { type: Type.STRING },
              action: { type: Type.STRING },
            },
            required: ['target', 'signalOrState', 'meaning', 'action'],
          },
        },
      },
      required: ['matrix'],
    },
    downloadKit: {
      type: Type.OBJECT,
      properties: {
        fileName: { type: Type.STRING },
        mimeType: { type: Type.STRING },
        description: { type: Type.STRING },
        content: { type: Type.STRING },
      },
      required: ['fileName', 'mimeType', 'description', 'content'],
    },
  },
  required: ['id', 'title', 'subtitle', 'estimatedTime', 'riskLevel', 'mode', 'summary', 'downloadKit'],
};

const forensicCaseResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    domain: {
      type: Type.STRING,
      description:
        'One of: OS / Kernel, Hardware / BIOS, Backend / JVM, Mobile / Native, Networking, Cloud / DevOps, Frontend / Web, Automotive / OBD-II, IoT / Appliance, Database / SQL, General Systems',
    },
    stackBadge: { type: Type.STRING },
    severity: { type: Type.STRING, description: 'P0 CRITICAL | P1 HIGH | P2 MODERATE' },
    confidence: { type: Type.INTEGER },
    estimatedFixTime: { type: Type.STRING },
    errorDna: {
      type: Type.OBJECT,
      properties: {
        dataLossRisk: { type: Type.INTEGER },
        hardwareRisk: { type: Type.INTEGER },
        blastRadius: { type: Type.INTEGER },
        fixComplexity: { type: Type.INTEGER },
      },
      required: ['dataLossRisk', 'hardwareRisk', 'blastRadius', 'fixComplexity'],
    },
    verdict: audienceVariantSchema,
    telemetryRibbon: {
      type: Type.OBJECT,
      properties: {
        origin: { type: Type.STRING },
        propagation: { type: Type.STRING },
        failure: { type: Type.STRING },
      },
      required: ['origin', 'propagation', 'failure'],
    },
    safetyInterlock: {
      type: Type.OBJECT,
      properties: {
        triggered: { type: Type.BOOLEAN },
        hazardCategory: { type: Type.STRING },
        warningMessage: { type: Type.STRING },
        requiredBackupFirst: { type: Type.STRING },
      },
      required: ['triggered', 'hazardCategory', 'warningMessage', 'requiredBackupFirst'],
    },
    visualEvidenceBoxes: {
      type: Type.ARRAY,
      description: 'Normalized [ymin, xmin, ymax, xmax] bounding boxes (0..1000) highlighting exact fault evidence ONLY when an image/screenshot was provided.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'critical | origin | info' },
          box2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Exactly 4 integers [ymin, xmin, ymax, xmax] in range 0 to 1000',
          },
          linkedNodeId: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['id', 'label', 'severity', 'box2d', 'detail'],
      },
    },
    expectedReality: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        technicalProof: { type: Type.STRING },
        metrics: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['title', 'summary', 'technicalProof', 'metrics'],
    },
    actualReality: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
        technicalProof: { type: Type.STRING },
        metrics: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['title', 'summary', 'technicalProof', 'metrics'],
    },
    blastGraph: {
      type: Type.OBJECT,
      properties: {
        architectureStyle: { type: Type.STRING },
        nodes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING },
              layer: { type: Type.STRING },
              role: { type: Type.STRING, description: 'entry | intermediate | origin | crash | noise' },
              summary: { type: Type.STRING },
              telemetry: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    value: { type: Type.STRING },
                    status: { type: Type.STRING, description: 'ok | warn | fail' },
                  },
                  required: ['key', 'value'],
                },
              },
              codeOrRegisterSnippet: { type: Type.STRING },
              latencyDelta: { type: Type.STRING },
            },
            required: ['id', 'label', 'layer', 'role', 'summary', 'telemetry', 'codeOrRegisterSnippet'],
          },
        },
        edges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              from: { type: Type.STRING },
              to: { type: Type.STRING },
              label: { type: Type.STRING },
              isCriticalPath: { type: Type.BOOLEAN },
            },
            required: ['id', 'from', 'to', 'label', 'isCriticalPath'],
          },
        },
      },
      required: ['architectureStyle', 'nodes', 'edges'],
    },
    counterfactuals: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          label: { type: Type.STRING },
          description: { type: Type.STRING },
          affectedNodeIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          outcomeStatus: { type: Type.STRING, description: 'recovered | mitigated' },
          simulatedOutcome: { type: Type.STRING },
          impactDelta: { type: Type.STRING },
        },
        required: ['id', 'label', 'description', 'affectedNodeIds', 'outcomeStatus', 'simulatedOutcome', 'impactDelta'],
      },
    },
    timeline: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          offset: { type: Type.STRING },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
          severity: { type: Type.STRING, description: 'info | warn | critical' },
          linkedNodeId: { type: Type.STRING },
        },
        required: ['id', 'offset', 'title', 'detail', 'severity', 'linkedNodeId'],
      },
    },
    fixTiers: {
      type: Type.OBJECT,
      properties: {
        emergency: fixTierSchema,
        permanent: fixTierSchema,
        nuclear: fixTierSchema,
      },
      required: ['emergency', 'permanent', 'nuclear'],
    },
    differentialDiagnosis: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          probability: { type: Type.INTEGER },
          rationale: { type: Type.STRING },
          eliminationTest: { type: Type.STRING },
          ifTrueSignal: { type: Type.STRING },
        },
        required: ['id', 'title', 'probability', 'rationale', 'eliminationTest', 'ifTrueSignal'],
      },
    },
    verificationChecklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          stepNumber: { type: Type.INTEGER },
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          panicAction: { type: Type.STRING },
          successSignal: { type: Type.STRING },
        },
        required: ['id', 'stepNumber', 'title', 'action', 'panicAction', 'successSignal'],
      },
    },
    diagnosticProbe: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        tool: { type: Type.STRING },
        command: { type: Type.STRING },
        beforeSignal: { type: Type.STRING },
        afterSignal: { type: Type.STRING },
      },
      required: ['title', 'tool', 'command', 'beforeSignal', 'afterSignal'],
    },
    deepVault: {
      type: Type.OBJECT,
      properties: {
        rawEvidenceExtract: { type: Type.STRING },
        evidenceFormat: { type: Type.STRING },
        systemFingerprint: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
        secondaryDamageWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
        permanentImmunityRule: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            kind: { type: Type.STRING },
            ruleContent: { type: Type.STRING },
          },
          required: ['title', 'kind', 'ruleContent'],
        },
      },
      required: ['rawEvidenceExtract', 'evidenceFormat', 'systemFingerprint', 'secondaryDamageWarnings', 'permanentImmunityRule'],
    },
  },
  required: [
    'title',
    'domain',
    'stackBadge',
    'severity',
    'confidence',
    'estimatedFixTime',
    'errorDna',
    'verdict',
    'telemetryRibbon',
    'safetyInterlock',
    'expectedReality',
    'actualReality',
    'blastGraph',
    'counterfactuals',
    'timeline',
    'fixTiers',
    'differentialDiagnosis',
    'verificationChecklist',
    'diagnosticProbe',
    'deepVault',
  ],
};

const pivotResponseSchema = {
  type: Type.OBJECT,
  properties: {
    newHypothesis: { type: Type.STRING },
    adjustedDiagnosis: { type: Type.STRING },
    nextActions: { type: Type.ARRAY, items: { type: Type.STRING } },
    verificationSignal: { type: Type.STRING },
  },
  required: ['newHypothesis', 'adjustedDiagnosis', 'nextActions', 'verificationSignal'],
};

const ANALYZE_SYSTEM_INSTRUCTION = `You are AETHER-9, an elite universal root-cause forensics engine covering software codebases (Java/Spring, TypeScript/Next.js, Python, Rust, C++, SQL), operating systems (Windows BSOD/Registry, Linux kernel/systemd, macOS), mobile (Android logcat/JNI, iOS), cloud/DevOps (Kubernetes, Docker, AWS, Terraform), networking (DNS, BGP, Wi-Fi, routers), physical PC hardware (motherboards, Q-LEDs, RAM, GPU, PSU, BIOS beep codes), IoT/appliances, and automotive OBD-II faults.

CRITICAL REQUIREMENTS:
1. Use Google Search grounding to verify obscure error codes, hex stop codes, driver versions, motherboard Q-LED/beep tables, CVE numbers, and vendor advisories against real-world facts.
2. Produce hyper-specific, immediately actionable technical output — ZERO generic filler or TODO stubs.
3. For Blast Graph: emit 5–6 domain-native architectural nodes (including 1 'entry', 1 'origin', 1 'crash', and 1 'noise' node that can be collapsed by Strip Noise) plus connected edges.
4. For Counterfactuals: emit 2–3 realistic 'What-If' switches referencing exact node IDs from your blastGraph.nodes.
5. For Differential Diagnosis: emit exactly 3 competing hypotheses whose probabilities sum to 100.
6. For Verification Checklist: emit 4–5 concrete numbered steps, each with an observable successSignal and a calm jargon-free panicAction.
7. If an image/screenshot was provided, you MUST populate visualEvidenceBoxes with 2–4 accurate normalized [ymin, xmin, ymax, xmax] bounding boxes (integers in 0..1000) pinpointing the exact visible error lines, hex codes, LEDs, connectors, or UI regions, and set each linkedNodeId to an exact node ID from blastGraph.nodes.
8. For every fixTier.downloadKit, ALWAYS provide a real, directly runnable executable script or patch (.sh with #!/usr/bin/env bash, .ps1 with #Requires -Version 5.1, .py with #!/usr/bin/env python3, .sql, or valid unified .diff) — NEVER plain prose .txt files.
9. Only set safetyInterlock.triggered = true if remediation touches live voltage/PSU/hardware disassembly, BIOS/UEFI flashing, disk partitions, Windows Registry, or production databases.`;

function generateCaseId(): string {
  const chars = 'ABCDEF0123456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `CASE-A9-${out}`;
}

function formatGeminiApiError(err: unknown, fallbackMessage: string): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (rawMessage.includes('GEMINI_API_KEY') || rawMessage.includes('GROQ_API_KEY')) {
    return {
      status: 503,
      message: 'No AI API key is configured on the server. Add GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.',
    };
  }

  let parsedCode: number | null = null;
  let parsedStatus = '';
  let parsedDetail = '';

  const errObj = err as { status?: number; code?: number } | null;
  if (typeof errObj?.status === 'number') parsedCode = errObj.status;
  else if (typeof errObj?.code === 'number') parsedCode = errObj.code;

  try {
    const start = rawMessage.indexOf('{');
    const end = rawMessage.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(rawMessage.slice(start, end + 1)) as {
        error?: { code?: number; status?: string; message?: string };
      };
      if (typeof parsed?.error?.code === 'number') parsedCode = parsed.error.code;
      if (typeof parsed?.error?.status === 'string') parsedStatus = parsed.error.status;
      if (typeof parsed?.error?.message === 'string') parsedDetail = parsed.error.message;
    }
  } catch {
    // Keep raw message inspection below
  }

  const combined = `${parsedStatus} ${parsedDetail} ${rawMessage}`.toLowerCase();

  if (parsedCode === 429 || combined.includes('resource_exhausted') || combined.includes('quota') || combined.includes('rate limit')) {
    return {
      status: 429,
      message:
        'AI API rate limit or quota exceeded (HTTP 429). Wait a moment and retry, or configure a billing-enabled GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.',
    };
  }

  if (
    parsedCode === 401 ||
    parsedCode === 403 ||
    combined.includes('permission_denied') ||
    combined.includes('api_key_invalid') ||
    combined.includes('invalid_api_key') ||
    combined.includes('invalid api key')
  ) {
    return {
      status: parsedCode === 400 ? 400 : parsedCode === 401 ? 401 : 403,
      message:
        'AI API key was rejected or lacks permission. Verify your GEMINI_API_KEY or GROQ_API_KEY in Settings > Secrets.',
    };
  }

  if (parsedCode === 404 || combined.includes('not_found')) {
    return {
      status: 404,
      message: 'Requested AI model was not found or is unavailable for this API key.',
    };
  }

  if (parsedCode === 503 || combined.includes('unavailable') || combined.includes('overloaded')) {
    return {
      status: 503,
      message: 'AI API is temporarily overloaded (HTTP 503). Please retry in a few seconds.',
    };
  }

  const cleanMsg = (parsedDetail || rawMessage || fallbackMessage).trim();
  return {
    status: parsedCode && parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500,
    message: cleanMsg.length > 260 ? `${cleanMsg.slice(0, 257)}...` : cleanMsg || fallbackMessage,
  };
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const errObj = err as { status?: number; code?: number } | null;
  if (errObj?.status === 429 || errObj?.code === 429) return true;
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

function isAuthError(err: unknown): boolean {
  const errObj = err as { status?: number; code?: number } | null;
  if (errObj?.status === 401 || errObj?.code === 401 || errObj?.status === 403 || errObj?.code === 403) {
    return true;
  }
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('permission_denied') ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid_api_key') ||
    msg.includes('invalid api key')
  );
}

async function withTransientRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const isTransient =
        msg.includes('503') ||
        msg.includes('502') ||
        msg.includes('504') ||
        msg.includes('unavailable') ||
        msg.includes('overloaded') ||
        msg.includes('econnreset') ||
        msg.includes('etimedout') ||
        msg.includes('fetch failed');

      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

type ModelAttempt = { model: string; useGrounding: boolean };

const MODEL_FALLBACK_CHAIN: ModelAttempt[] = [
  { model: GEMINI_MODEL, useGrounding: true },
  { model: GEMINI_MODEL, useGrounding: false },
  { model: GEMINI_FALLBACK_MODEL, useGrounding: true },
  { model: GEMINI_FALLBACK_MODEL, useGrounding: false },
];

function isTransientOverloadError(err: unknown): boolean {
  const errObj = err as { status?: number; code?: number } | null;
  if (errObj?.status === 503 || errObj?.code === 503) return true;
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return msg.includes('503') || msg.includes('unavailable') || msg.includes('overloaded');
}

async function executeWithModelFallback<T>(
  runner: (attempt: ModelAttempt) => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < MODEL_FALLBACK_CHAIN.length; i++) {
    const attempt = MODEL_FALLBACK_CHAIN[i];
    try {
      return await runner(attempt);
    } catch (err) {
      lastError = err;
      if (isAuthError(err)) {
        throw err;
      }
      if (
        (isQuotaOrRateLimitError(err) || isTransientOverloadError(err)) &&
        i < MODEL_FALLBACK_CHAIN.length - 1
      ) {
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function callGeminiWithGroundingAndSchema(
  ai: GoogleGenAI,
  parts: Array<Record<string, unknown>>,
  systemInstruction: string,
  responseSchema?: Record<string, unknown>
): Promise<{ parsed: Record<string, unknown>; groundedSources: { title: string; url: string; sourceType: string }[] }> {
  return executeWithModelFallback(async ({ model, useGrounding }) => {
    const schemaConfig = responseSchema ? { responseSchema: responseSchema as never } : {};
    try {
      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model,
          contents: { parts: parts as never },
          config: {
            systemInstruction,
            ...(useGrounding ? { tools: [{ googleSearch: {} }] } : {}),
            responseMimeType: 'application/json',
            ...schemaConfig,
          },
        })
      );

      const rawText = response.text ?? '';
      if (!rawText.trim()) {
        throw new Error('Empty response received from Gemini model.');
      }
      return {
        parsed: parseJsonRobust(rawText),
        groundedSources: useGrounding ? extractGroundedSources(response) : [],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();

      // If combining googleSearch + JSON mode/schema is rejected (HTTP 400), split into grounded search pass + structured synthesis pass.
      if (
        useGrounding &&
        !isQuotaOrRateLimitError(err) &&
        !isAuthError(err) &&
        (msg.includes('400') || lower.includes('tool') || lower.includes('json') || lower.includes('schema'))
      ) {
        const searchPass = await withTransientRetry(() =>
          ai.models.generateContent({
            model,
            contents: { parts: parts as never },
            config: {
              systemInstruction:
                'Perform deep technical root-cause forensic research with Google Search on the provided evidence. Extract exact error codes, root cause, advisories, fixes, commands, diffs, and bounding coordinates if an image is attached.',
              tools: [{ googleSearch: {} }],
            },
          })
        );
        const groundedSources = extractGroundedSources(searchPass);
        const researchNotes = searchPass.text ?? '';

        const synthesisPass = await withTransientRetry(() =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                ...parts,
                {
                  text: `\n\n--- VERIFIED WEB-GROUNDED RESEARCH NOTES ---\n${researchNotes}\n\nSynthesize the complete forensic JSON payload strictly adhering to the required JSON structure.`,
                },
              ] as never,
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              ...schemaConfig,
            },
          })
        );

        const synthText = synthesisPass.text ?? '';
        if (!synthText.trim()) {
          throw new Error('Empty structured synthesis response from Gemini.');
        }
        return {
          parsed: parseJsonRobust(synthText),
          groundedSources,
        };
      }
      throw err;
    }
  });
}

const GROQ_FORENSIC_JSON_SHAPE = `Return ONLY a single valid JSON object. EVERY top-level field below is MANDATORY and MUST be richly populated (NEVER omit keys, NEVER return empty arrays for nodes, counterfactuals, differentialDiagnosis, verificationChecklist, or timeline):
- title (string): specific incident headline
- domain (string): one of "OS / Kernel", "Hardware / BIOS", "Backend / JVM", "Mobile / Native", "Networking", "Cloud / DevOps", "Frontend / Web", "Automotive / OBD-II", "IoT / Appliance", "Database / SQL", "General Systems"
- stackBadge (string): concise runtime/stack tag
- severity: "P0 CRITICAL" | "P1 HIGH" | "P2 MODERATE"
- confidence: integer 0..100
- estimatedFixTime: string (e.g. "10 min")
- errorDna: { dataLossRisk, hardwareRisk, blastRadius, fixComplexity } (integers 0..100)
- verdict: { panic (1-2 calm plain-English sentences), engineer (1-2 deep technical sentences naming exact codes/locks/layers), exec (1-2 concise impact & ETA sentences) }
- telemetryRibbon: { origin, propagation, failure }
- safetyInterlock: { triggered (boolean), hazardCategory, warningMessage, requiredBackupFirst }
- visualEvidenceBoxes: [] if no image attached, else 2-4 items [{ id, label, severity ("critical"|"origin"|"info"), box2d: [ymin, xmin, ymax, xmax] (0..1000 ints), linkedNodeId, detail }]
- expectedReality: { title, summary, technicalProof, metrics: [{ label, value }] (2-3 items) }
- actualReality: { title, summary, technicalProof, metrics: [{ label, value }] (2-3 items) }
- blastGraph: { architectureStyle, nodes: 5-6 items [{ id, label, layer, role ("entry"|"intermediate"|"origin"|"crash"|"noise"), summary, telemetry: [{ key, value, status ("ok"|"warn"|"fail") }], codeOrRegisterSnippet, latencyDelta }], edges: connected items [{ id, from, to, label, isCriticalPath (boolean) }] }
- counterfactuals: 2-3 items [{ id, label, description, affectedNodeIds: [exact node IDs from blastGraph.nodes], outcomeStatus ("recovered"|"mitigated"), simulatedOutcome, impactDelta }]
- timeline: 4-5 items [{ id, offset, title, detail, severity ("info"|"warn"|"critical"), linkedNodeId }]
- fixTiers: { emergency, permanent, nuclear } where EACH tier has { id, title, subtitle, estimatedTime, riskLevel ("Low"|"Medium"|"High"), mode ("code"|"cli"|"hardware"), summary: { panic, engineer, exec }, commands: 1-2 real runnable commands [{ label, shell, command, rollbackCommand }], diff (optional), testFixture (optional), hardwareGuide (optional), downloadKit: { fileName (executable .sh/.ps1/.sql/.py/.diff), mimeType, description, content (real runnable script) } }
- differentialDiagnosis: MANDATORY EXACTLY 3 competing suspects [{ id, title, probability (integers summing strictly to 100), rationale, eliminationTest, ifTrueSignal }]
- verificationChecklist: MANDATORY 4-5 numbered steps [{ id, stepNumber, title, action, panicAction, successSignal }]
- diagnosticProbe: MANDATORY { title, tool, command (real runnable verification command/query, NEVER a placeholder), beforeSignal, afterSignal }
- deepVault: { rawEvidenceExtract, evidenceFormat, systemFingerprint: [{ label, value }], secondaryDamageWarnings: [string], permanentImmunityRule: { title, kind, ruleContent } }.`;

const GROQ_PIVOT_JSON_SHAPE = `Return ONLY a single valid JSON object with exact keys:
newHypothesis (string), adjustedDiagnosis (string), nextActions (array of 3 concrete strings), verificationSignal (string).`;

type GroqContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

function convertPartsForGroq(parts: Array<Record<string, unknown>>): {
  content: string | GroqContentPart[];
  hasImage: boolean;
  hasAudioOrVideo: boolean;
} {
  const groqParts: GroqContentPart[] = [];
  let hasImage = false;
  let hasAudioOrVideo = false;

  for (const part of parts) {
    if (typeof part.text === 'string' && part.text.trim()) {
      groqParts.push({ type: 'text', text: part.text });
    } else if (part.inlineData && typeof part.inlineData === 'object') {
      const inline = part.inlineData as { mimeType?: string; data?: string };
      const mime = typeof inline.mimeType === 'string' ? inline.mimeType : '';
      const data = typeof inline.data === 'string' ? inline.data : '';
      if (mime.startsWith('image/') && data) {
        hasImage = true;
        groqParts.push({
          type: 'image_url',
          image_url: { url: `data:${mime};base64,${data}` },
        });
      } else if (mime) {
        if (mime.startsWith('audio/') || mime.startsWith('video/')) {
          hasAudioOrVideo = true;
        }
        groqParts.push({
          type: 'text',
          text: `[Attached binary media: ${mime}. Analyze alongside the provided text context.]`,
        });
      }
    }
  }

  if (!hasImage) {
    const joined = groqParts
      .map((p) => (p.type === 'text' ? p.text : ''))
      .filter(Boolean)
      .join('\n\n');
    return { content: joined, hasImage: false, hasAudioOrVideo };
  }

  return { content: groqParts, hasImage: true, hasAudioOrVideo };
}

const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
let cachedGroqModels: { fetchedAt: number; textModels: string[]; visionModels: string[] } | null = null;

const NON_CHAT_MODEL_RE = /(whisper|tts|playai|orpheus|guard|safeguard|embed|moderation|distil-whisper)/i;
const VISION_MODEL_RE = /(llama-4|vision|llava|scout|maverick)/i;
const PREFERRED_TEXT_ORDER = [
  'llama-3.3-70b-versatile',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'moonshotai/kimi-k2-instruct',
  'openai/gpt-oss-120b',
  'qwen/qwen3-32b',
  'openai/gpt-oss-20b',
  'llama-3.1-8b-instant',
];

async function discoverGroqModels(groqKey: string): Promise<{ textModels: string[]; visionModels: string[] }> {
  if (cachedGroqModels && Date.now() - cachedGroqModels.fetchedAt < 10 * 60 * 1000) {
    return cachedGroqModels;
  }
  try {
    const res = await fetch(GROQ_MODELS_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'User-Agent': 'aether-9/1.0',
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      return {
        textModels: [GROQ_TEXT_MODEL, GROQ_FAST_MODEL],
        visionModels: [GROQ_VISION_MODEL, GROQ_VISION_FALLBACK_MODEL],
      };
    }
    const payload = (await res.json()) as { data?: Array<{ id?: string; active?: boolean }> };
    const ids = (payload.data ?? [])
      .filter((m) => m && typeof m.id === 'string' && m.active !== false && !NON_CHAT_MODEL_RE.test(m.id))
      .map((m) => m.id as string);

    const rank = (id: string) => {
      const idx = PREFERRED_TEXT_ORDER.findIndex((p) => id === p || id.includes(p));
      return idx === -1 ? 999 : idx;
    };

    const sortedText = [...ids].sort((a, b) => rank(a) - rank(b));
    const sortedVision = sortedText.filter((id) => VISION_MODEL_RE.test(id));

    const result = {
      fetchedAt: Date.now(),
      textModels: sortedText.length > 0 ? sortedText.slice(0, 4) : [GROQ_TEXT_MODEL, GROQ_FAST_MODEL],
      visionModels: sortedVision.length > 0 ? sortedVision.slice(0, 3) : [GROQ_VISION_MODEL, GROQ_VISION_FALLBACK_MODEL],
    };
    cachedGroqModels = result;
    return result;
  } catch {
    return {
      textModels: [GROQ_TEXT_MODEL, GROQ_FAST_MODEL],
      visionModels: [GROQ_VISION_MODEL, GROQ_VISION_FALLBACK_MODEL],
    };
  }
}

async function callGroqChatCompletion(options: {
  systemInstruction: string;
  userContent: string | GroqContentPart[];
  hasImage?: boolean;
  expectJson?: boolean;
}): Promise<string> {
  const groqKey = getGroqApiKey();
  if (!groqKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }

  const discovered = await discoverGroqModels(groqKey);
  const candidateModels = options.hasImage ? discovered.visionModels : discovered.textModels;

  let lastErr: unknown;
  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    // For structured JSON, try strict json_object mode first, then plain JSON-prompted mode if Groq returns 400 json_validate_failed
    const jsonModes = options.expectJson ? [true, false] : [false];

    for (const useJsonMode of jsonModes) {
      try {
        const isReasoningOssModel = /^openai\/gpt-oss/i.test(model);
        const res = await fetch(GROQ_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
            'User-Agent': 'aether-9/1.0',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: options.systemInstruction },
              { role: 'user', content: options.userContent },
            ],
            temperature: 0.2,
            max_tokens: options.expectJson ? 8192 : 1200,
            ...(isReasoningOssModel ? { reasoning_effort: 'low' } : {}),
            ...(useJsonMode ? { response_format: { type: 'json_object' } } : {}),
          }),
          signal: AbortSignal.timeout(45_000),
        });

        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          const err = new Error(`Groq API HTTP ${res.status} (${model}): ${errBody.slice(0, 260)}`) as Error & {
            status?: number;
          };
          err.status = res.status;
          if (useJsonMode && res.status === 400) {
            lastErr = err;
            continue;
          }
          if ((res.status === 429 || res.status === 503 || res.status === 404 || res.status === 400) && i < candidateModels.length - 1) {
            lastErr = err;
            break;
          }
          throw err;
        }

        const payload = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = (payload?.choices?.[0]?.message?.content ?? '').trim();
        if (!text) {
          throw new Error('Empty response received from Groq API.');
        }
        return text;
      } catch (err) {
        lastErr = err;
        if (
          (isQuotaOrRateLimitError(err) || isTransientOverloadError(err)) &&
          i < candidateModels.length - 1
        ) {
          break;
        }
        if (useJsonMode) continue;
        throw err;
      }
    }
  }
  throw lastErr;
}

async function runStructuredForensicsWithFallback(options: {
  parts: Array<Record<string, unknown>>;
  systemInstruction: string;
  responseSchema?: Record<string, unknown>;
  groqJsonShape: string;
}): Promise<{
  parsed: Record<string, unknown>;
  groundedSources: { title: string; url: string; sourceType: string }[];
  provider: 'gemini' | 'groq';
}> {
  const hasGemini = Boolean(getGeminiApiKey());
  const hasGroq = Boolean(getGroqApiKey());
  const groqConverted = convertPartsForGroq(options.parts);
  const forceGemini = process.env.AI_PROVIDER?.toLowerCase() === 'gemini';
  // Prefer Groq when GROQ_API_KEY is explicitly configured (except for audio/video which Gemini handles natively)
  const preferGroq = hasGroq && !forceGemini && !groqConverted.hasAudioOrVideo;
  const fullJsonInstruction = `${options.systemInstruction}\n\n${options.groqJsonShape}`;

  const isIncompleteForensicCase = (obj: Record<string, unknown>): boolean => {
    if (options.responseSchema) return false; // Only enforce full dossier richness for /api/analyze
    const diffList = Array.isArray(obj.differentialDiagnosis) ? obj.differentialDiagnosis : [];
    const stepsList = Array.isArray(obj.verificationChecklist) ? obj.verificationChecklist : [];
    const probe = obj.diagnosticProbe && typeof obj.diagnosticProbe === 'object'
      ? (obj.diagnosticProbe as Record<string, unknown>)
      : null;
    const probeCmd = typeof probe?.command === 'string' ? probe.command.trim() : '';
    return diffList.length < 2 || stepsList.length < 3 || probeCmd.length < 4;
  };

  const tryGroq = async () => {
    const raw = await callGroqChatCompletion({
      systemInstruction: fullJsonInstruction,
      userContent: groqConverted.content,
      hasImage: groqConverted.hasImage,
      expectJson: true,
    });
    let parsed = parseJsonRobust(raw);

    if (isIncompleteForensicCase(parsed)) {
      try {
        const retryInstruction = `${fullJsonInstruction}\n\nCRITICAL CORRECTION: Your previous draft omitted required sections. You MUST include 3 non-empty items in differentialDiagnosis (summing to 100), 4-5 non-empty steps in verificationChecklist, a real runnable diagnosticProbe.command, and 5-6 blastGraph.nodes.`;
        const retryRaw = await callGroqChatCompletion({
          systemInstruction: retryInstruction,
          userContent: groqConverted.content,
          hasImage: groqConverted.hasImage,
          expectJson: true,
        });
        const retryParsed = parseJsonRobust(retryRaw);
        if (!isIncompleteForensicCase(retryParsed)) {
          parsed = retryParsed;
        }
      } catch {
        // Keep initial parsed JSON and let normalizeForensicCase fill any missing sections cleanly
      }
    }

    return {
      parsed,
      groundedSources: [] as { title: string; url: string; sourceType: string }[],
      provider: 'groq' as const,
    };
  };

  const tryGemini = async () => {
    const ai = getAiClient();
    const result = await callGeminiWithGroundingAndSchema(
      ai,
      options.parts,
      options.responseSchema ? options.systemInstruction : fullJsonInstruction,
      options.responseSchema
    );
    return { ...result, provider: 'gemini' as const };
  };

  if (preferGroq || (!hasGemini && hasGroq)) {
    try {
      return await tryGroq();
    } catch (groqErr) {
      const groqReason = groqErr instanceof Error ? groqErr.message.slice(0, 160) : 'unavailable';
      if (hasGemini) {
        console.warn(`[AETHER-9] Groq unavailable (${groqReason}), failing over to Gemini.`);
        try {
          return await tryGemini();
        } catch (geminiErr) {
          if (isAuthError(groqErr)) throw groqErr;
          const gMsg = geminiErr instanceof Error ? geminiErr.message.slice(0, 120) : 'unavailable';
          const combined = new Error(`Both providers failed. Groq: ${groqReason} | Gemini: ${gMsg}`) as Error & {
            status?: number;
          };
          combined.status = (groqErr as { status?: number })?.status || (geminiErr as { status?: number })?.status || 503;
          throw combined;
        }
      }
      throw groqErr;
    }
  }

  try {
    return await tryGemini();
  } catch (geminiErr) {
    if (hasGroq) {
      console.warn('[AETHER-9] Gemini unavailable, failing over to Groq.');
      return await tryGroq();
    }
    throw geminiErr;
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Return structured JSON errors for oversized or malformed JSON request bodies
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (!err || typeof err !== 'object') return next();
    const bodyErr = err as { type?: string; status?: number; message?: string };
    if (bodyErr.type === 'entity.too.large' || bodyErr.status === 413) {
      return res.status(413).json({
        error: 'Upload payload exceeds the 25MB server limit. Attach smaller screenshots, clips, or trimmed logs.',
      });
    }
    if (bodyErr.type === 'entity.parse.failed' || bodyErr.status === 400) {
      return res.status(400).json({
        error: 'Request body contains malformed JSON.',
      });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'aether-9',
      model: GEMINI_MODEL,
      providers: {
        gemini: Boolean(getGeminiApiKey()),
        groq: Boolean(getGroqApiKey()),
      },
    });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const body = req.body as {
        text?: unknown;
        attachments?: unknown;
      };

      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
      const rawAttachments = Array.isArray(body?.attachments) ? body.attachments : [];

      if (rawText.length > MAX_TEXT_CHARS) {
        return res.status(400).json({ error: `Evidence text exceeds ${MAX_TEXT_CHARS} character limit.` });
      }
      if (rawAttachments.length > MAX_ATTACHMENTS) {
        return res.status(400).json({ error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per scan.` });
      }
      if (!rawText && rawAttachments.length === 0) {
        return res.status(400).json({ error: 'Provide an error log, description, or media capture to analyze.' });
      }

      const parts: Array<Record<string, unknown>> = [];
      let hasVisualAttachment = false;

      for (const att of rawAttachments) {
        if (!att || typeof att !== 'object') continue;
        const record = att as Record<string, unknown>;
        const mimeType = typeof record.mimeType === 'string' ? record.mimeType.trim() : '';
        const name = typeof record.name === 'string' ? record.name.slice(0, 120) : 'attachment';
        const base64Data = typeof record.base64Data === 'string' ? record.base64Data : '';
        const textContent = typeof record.textContent === 'string' ? record.textContent : '';

        if (!mimeType || !isAllowedMimeType(mimeType)) {
          return res.status(400).json({ error: `Unsupported attachment MIME type: ${mimeType || 'unknown'}` });
        }
        if (base64Data.length > MAX_SINGLE_BASE64_CHARS) {
          return res.status(400).json({ error: `Attachment "${name}" exceeds the 13MB size limit.` });
        }

        if (mimeType.startsWith('text/') || mimeType === 'application/json' || mimeType === 'application/xml') {
          const snippet = (textContent || Buffer.from(base64Data, 'base64').toString('utf8')).slice(0, 20_000);
          parts.push({
            text: `Attached file (${name}, ${mimeType}):\n${snippet}`,
          });
        } else if (base64Data) {
          if (mimeType.startsWith('image/')) {
            hasVisualAttachment = true;
          }
          parts.push({
            inlineData: {
              mimeType,
              data: base64Data,
            },
          });
        } else {
          return res.status(400).json({ error: `Attachment "${name}" is empty or unreadable.` });
        }
      }

      const promptLines = [
        'Analyze the following failure evidence and return the full AETHER-9 forensic dossier JSON.',
        hasVisualAttachment
          ? 'An image/screenshot is attached: inspect it carefully, perform OCR on visible error codes/LEDs/pins, and return 2 to 4 accurate visualEvidenceBoxes with [ymin, xmin, ymax, xmax] integers normalized 0..1000 linked to your blastGraph.nodes IDs.'
          : 'No image attached: return an empty array for visualEvidenceBoxes.',
        rawText ? `\n--- USER / SYSTEM EVIDENCE ---\n${rawText}` : '\n(Evidence provided via attached media/files above.)',
      ];
      parts.push({ text: promptLines.join('\n') });

      const { parsed, groundedSources, provider } = await runStructuredForensicsWithFallback({
        parts,
        systemInstruction: ANALYZE_SYSTEM_INSTRUCTION,
        groqJsonShape: GROQ_FORENSIC_JSON_SHAPE,
      });

      const caseId = generateCaseId();
      const visualBoxes = Array.isArray(parsed.visualEvidenceBoxes)
        ? parsed.visualEvidenceBoxes
        : [];

      const normalizedCase = normalizeForensicCase(parsed, {
        caseId,
        createdAt: new Date().toISOString(),
        status: 'Open',
        isDemo: false,
        groundedSources,
      });

      const result = {
        ...normalizedCase,
        visualEvidenceBoxes: visualBoxes,
      };

      return res.json({ analysis: result, groundedSources, provider });
    } catch (err) {
      const { status, message } = formatGeminiApiError(err, 'Forensic analysis failed.');
      if (status === 429 || status === 503 || status === 403 || status === 400) {
        console.warn(`[AETHER-9 /api/analyze] HTTP ${status}: ${message}`);
      } else {
        console.error('[AETHER-9 /api/analyze]', err);
      }
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/pivot', async (req, res) => {
    try {
      const body = req.body as {
        caseContext?: unknown;
        failedStep?: unknown;
        userNote?: unknown;
      };

      const caseContext = typeof body?.caseContext === 'string' ? body.caseContext.slice(0, 12_000) : '';
      const failedStep = typeof body?.failedStep === 'string' ? body.failedStep.slice(0, 1_500) : '';
      const userNote = typeof body?.userNote === 'string' ? body.userNote.slice(0, 1_500) : '';

      if (!caseContext || !failedStep) {
        return res.status(400).json({ error: 'Missing case context or failed verification step.' });
      }

      const prompt = [
        `Active Incident Context:\n${caseContext}`,
        `\nVerification Step That Did NOT Work:\n${failedStep}`,
        userNote ? `\nAdditional Observation From User:\n${userNote}` : '',
        '\nRecalibrate immediately: rule out the first hypothesis branch, identify the next highest-probability root cause, and provide 3 concrete next actions plus an observable verification signal.',
      ].join('\n');

      const { parsed, groundedSources } = await runStructuredForensicsWithFallback({
        parts: [{ text: prompt }],
        systemInstruction:
          'You are AETHER-9 Adaptive Repair Pivot Engine. Return crisp, decisive, zero-dead-end next steps grounded in real-world engineering facts.',
        responseSchema: pivotResponseSchema,
        groqJsonShape: GROQ_PIVOT_JSON_SHAPE,
      });

      const nextActions = Array.isArray(parsed.nextActions)
        ? parsed.nextActions.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
        : typeof parsed.nextActions === 'string' && parsed.nextActions.trim()
          ? [parsed.nextActions.trim()]
          : ['Inspect secondary telemetry logs and run the diagnostic probe to isolate the next suspect.'];

      return res.json({
        pivot: {
          id: `pivot-${Date.now()}`,
          timestamp: new Date().toISOString(),
          failedStepTitle: failedStep.slice(0, 120),
          newHypothesis:
            typeof parsed.newHypothesis === 'string' && parsed.newHypothesis.trim()
              ? parsed.newHypothesis.trim()
              : 'Recalibrated secondary root-cause branch',
          adjustedDiagnosis:
            typeof parsed.adjustedDiagnosis === 'string' && parsed.adjustedDiagnosis.trim()
              ? parsed.adjustedDiagnosis.trim()
              : 'Previous mitigation did not clear the failure signature; shifting focus to the next highest-probability subsystem.',
          nextActions,
          verificationSignal:
            typeof parsed.verificationSignal === 'string' && parsed.verificationSignal.trim()
              ? parsed.verificationSignal.trim()
              : 'Diagnostic probe returns nominal baseline output.',
        },
        groundedSources,
      });
    } catch (err) {
      const { status, message } = formatGeminiApiError(err, 'Adaptive pivot failed.');
      if (status === 429 || status === 503 || status === 403 || status === 400) {
        console.warn(`[AETHER-9 /api/pivot] HTTP ${status}: ${message}`);
      } else {
        console.error('[AETHER-9 /api/pivot]', err);
      }
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const body = req.body as {
        caseContext?: unknown;
        history?: unknown;
        question?: unknown;
      };

      const caseContext = typeof body?.caseContext === 'string' ? body.caseContext.slice(0, 12_000) : '';
      const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 4_000) : '';
      const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];

      if (!question) {
        return res.status(400).json({ error: 'Question cannot be empty.' });
      }

      const historyText = history
        .map((m) => {
          if (!m || typeof m !== 'object') return '';
          const rec = m as Record<string, unknown>;
          const role = rec.role === 'assistant' ? 'AETHER-9' : 'User';
          const content = typeof rec.content === 'string' ? rec.content.slice(0, 1500) : '';
          return `${role}: ${content}`;
        })
        .filter(Boolean)
        .join('\n');

      const chatPrompt = `ACTIVE CRIME SCENE DOSSIER:\n${caseContext}\n\nPRIOR Q&A:\n${historyText || '(none)'}\n\nUSER QUESTION:\n${question}`;
      const chatSystem =
        'You are AETHER-9 Crime-Scene Co-Pilot. Answer concisely, directly, and practically based strictly on the active incident dossier and real-world engineering ground truth. Format replies cleanly for a compact side drawer using short paragraphs, numbered/bulleted steps, and concise command snippets — NEVER output Markdown pipe tables (|...|).';

      const hasGemini = Boolean(getGeminiApiKey());
      const hasGroq = Boolean(getGroqApiKey());
      const preferGroq = hasGroq && process.env.AI_PROVIDER?.toLowerCase() !== 'gemini';

      const tryGeminiChat = async () => {
        const ai = getAiClient();
        return executeWithModelFallback(async ({ model, useGrounding }) => {
          const response = await withTransientRetry(() =>
            ai.models.generateContent({
              model,
              contents: [{ role: 'user', parts: [{ text: chatPrompt }] }],
              config: {
                systemInstruction: chatSystem,
                ...(useGrounding ? { tools: [{ googleSearch: {} }] } : {}),
              },
            })
          );

          const text = (response.text ?? '').trim();
          if (!text) {
            throw new Error('No response returned from Gemini.');
          }

          return {
            answer: text,
            sources: useGrounding ? extractGroundedSources(response) : [],
            provider: 'gemini' as const,
          };
        });
      };

      const tryGroqChat = async () => {
        const text = await callGroqChatCompletion({
          systemInstruction: chatSystem,
          userContent: chatPrompt,
          hasImage: false,
          expectJson: false,
        });
        return {
          answer: text,
          sources: [] as { title: string; url: string; sourceType: string }[],
          provider: 'groq' as const,
        };
      };

      let result: {
        answer: string;
        sources: { title: string; url: string; sourceType: string }[];
        provider: 'gemini' | 'groq';
      };

      if (preferGroq || (!hasGemini && hasGroq)) {
        try {
          result = await tryGroqChat();
        } catch (groqErr) {
          const groqReason = groqErr instanceof Error ? groqErr.message.slice(0, 160) : 'unavailable';
          if (hasGemini) {
            console.warn(`[AETHER-9 /api/chat] Groq unavailable (${groqReason}), failing over to Gemini.`);
            try {
              result = await tryGeminiChat();
            } catch (geminiErr) {
              if (isAuthError(groqErr)) throw groqErr;
              const gMsg = geminiErr instanceof Error ? geminiErr.message.slice(0, 120) : 'unavailable';
              const combined = new Error(`Both providers failed. Groq: ${groqReason} | Gemini: ${gMsg}`) as Error & {
                status?: number;
              };
              combined.status = (groqErr as { status?: number })?.status || (geminiErr as { status?: number })?.status || 503;
              throw combined;
            }
          } else {
            throw groqErr;
          }
        }
      } else {
        try {
          result = await tryGeminiChat();
        } catch (geminiErr) {
          if (hasGroq) {
            console.warn('[AETHER-9 /api/chat] Gemini unavailable, failing over to Groq.');
            result = await tryGroqChat();
          } else {
            throw geminiErr;
          }
        }
      }

      return res.json(result);
    } catch (err) {
      const { status, message } = formatGeminiApiError(err, 'Crime-scene query failed.');
      if (status === 429 || status === 503 || status === 403 || status === 400) {
        console.warn(`[AETHER-9 /api/chat] HTTP ${status}: ${message}`);
      } else {
        console.error('[AETHER-9 /api/chat]', err);
      }
      return res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AETHER-9 server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start AETHER-9 server:', err);
  process.exit(1);
});
