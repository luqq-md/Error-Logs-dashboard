import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Square,
  Copy,
  Download,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { AudienceDepth, ForensicCase, VerificationStep } from '../types/forensics';
import {
  buildImmunityRuleArtifact,
  recalculateSuspects,
  sanitizeExternalUrl,
} from '../utils/forensicsLogic';

interface RightIntelColumnProps {
  forensicCase: ForensicCase;
  depth: AudienceDepth;
  pivotingStepId: string | null;
  onRuleOutSuspect: (suspectId: string) => void;
  onRestoreSuspect?: (suspectId: string) => void;
  onResetSuspects: () => void;
  onToggleStep: (stepId: string) => void;
  onResetSteps?: () => void;
  onPivotStep: (step: VerificationStep) => void;
  onCopyText: (text: string, label: string) => void;
  onNotify?: (tone: 'info' | 'success' | 'warn' | 'error', message: string) => void;
}

function getSafeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function RightIntelColumn({
  forensicCase,
  depth,
  pivotingStepId,
  onRuleOutSuspect,
  onRestoreSuspect,
  onResetSuspects,
  onToggleStep,
  onResetSteps,
  onPivotStep,
  onCopyText,
  onNotify,
}: RightIntelColumnProps) {
  const [vaultOpen, setVaultOpen] = useState(false);

  function handleDownloadImmunityRule() {
    const artifact = buildImmunityRuleArtifact(forensicCase);
    const blob = new Blob([artifact.content], { type: artifact.mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = artifact.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.('success', `Downloaded ${artifact.fileName}`);
  }

  const ruledOutIds = forensicCase.ruledOutSuspectIds ?? [];
  const completedStepIds = forensicCase.completedStepIds ?? [];

  const suspects = useMemo(
    () => recalculateSuspects(forensicCase.differentialDiagnosis, ruledOutIds),
    [forensicCase.differentialDiagnosis, ruledOutIds]
  );

  const safeSources = useMemo(
    () =>
      forensicCase.groundedSources
        .map((s) => {
          const validUrl = sanitizeExternalUrl(s.url);
          return validUrl ? { ...s, url: validUrl } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [forensicCase.groundedSources]
  );

  const completedCount = forensicCase.verificationChecklist.filter((st) =>
    completedStepIds.includes(st.id)
  ).length;

  return (
    <div className="space-y-6">
      {/* 1. Differential Diagnosis (Hairline-Divided, No Nested Boxes) */}
      <section
        aria-label="Differential Diagnosis"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Differential Diagnosis
          </h2>
          {ruledOutIds.length > 0 && (
            <button
              type="button"
              onClick={onResetSuspects}
              className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Restore all
            </button>
          )}
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {suspects.map((suspect) => {
            const barColor = suspect.isRuledOut
              ? 'bg-zinc-200 dark:bg-zinc-800'
              : suspect.isPrimaryActive
                ? 'bg-amber-500'
                : 'bg-zinc-400 dark:bg-zinc-600';

            return (
              <div
                key={suspect.id}
                className={`px-6 py-4 transition-opacity ${
                  suspect.isRuledOut ? 'opacity-45' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className={`text-[11px] font-medium mb-0.5 ${
                        suspect.isRuledOut
                          ? 'text-zinc-400 line-through'
                          : suspect.isPrimaryActive
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {suspect.isRuledOut
                        ? 'Ruled out'
                        : suspect.isPrimaryActive
                          ? 'Primary suspect'
                          : 'Alternative suspect'}
                    </p>
                    <h3
                      className={`text-sm font-medium leading-snug ${
                        suspect.isRuledOut
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-950 dark:text-zinc-50'
                      }`}
                    >
                      {suspect.title}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-medium tabular-nums text-zinc-900 dark:text-zinc-100 shrink-0">
                    {suspect.effectiveProbability}%
                  </span>
                </div>

                {/* Minimal 3px progress bar */}
                <div className="h-[3px] w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden my-2.5">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                    style={{ width: `${suspect.effectiveProbability}%` }}
                  />
                </div>

                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {suspect.rationale}
                </p>

                <div className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400 space-y-1 leading-relaxed">
                  <p>
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">Test: </span>
                    {suspect.eliminationTest}
                  </p>
                  <p>
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">If true: </span>
                    {suspect.ifTrueSignal}
                  </p>
                </div>

                <div className="mt-2.5 flex justify-end">
                  {suspect.isRuledOut ? (
                    onRestoreSuspect && (
                      <button
                        type="button"
                        onClick={() => onRestoreSuspect(suspect.id)}
                        className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors cursor-pointer"
                      >
                        Restore suspect
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRuleOutSuspect(suspect.id)}
                      className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      Rule out suspect
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {suspects.length > 0 && suspects.every((s) => s.isRuledOut) && (
            <div className="px-6 py-4 bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-600 dark:text-zinc-400 flex items-center justify-between gap-3">
              <span>All initial hypotheses ruled out. Restore suspects or trigger a repair pivot below.</span>
              <button
                type="button"
                onClick={onResetSuspects}
                className="font-medium text-zinc-950 dark:text-zinc-100 underline shrink-0 cursor-pointer"
              >
                Restore
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Verification Checklist & Self-Healing Pivot Loop */}
      <section
        aria-label="Verification Checklist"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Verification Checklist
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            {completedCount > 0 && onResetSteps && (
              <button
                type="button"
                onClick={onResetSteps}
                className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {completedCount}/{forensicCase.verificationChecklist.length} verified
            </span>
          </div>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
          {forensicCase.verificationChecklist.map((step) => {
            const checked = completedStepIds.includes(step.id);
            const isPivoting = pivotingStepId === step.id;
            const actionCopy = depth === 'panic' ? step.panicAction : step.action;

            return (
              <div key={step.id} className="px-6 py-4">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleStep(step.id)}
                    aria-label={`${checked ? 'Uncheck' : 'Complete'} step ${step.stepNumber}: ${step.title}`}
                    className="mt-0.5 shrink-0 cursor-pointer transition-colors"
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="w-4 h-4 text-zinc-300 dark:text-zinc-600 hover:text-zinc-500 dark:hover:text-zinc-400" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs sm:text-[13px] font-medium leading-snug ${
                        checked
                          ? 'text-zinc-400 dark:text-zinc-500 line-through'
                          : 'text-zinc-950 dark:text-zinc-50'
                      }`}
                    >
                      {step.stepNumber}. {step.title}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                      {actionCopy}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-2 leading-relaxed">
                      <span className="font-medium">Success signal: </span>
                      {step.successSignal}
                    </p>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onPivotStep(step)}
                        disabled={Boolean(pivotingStepId)}
                        className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-50 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        {isPivoting ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        {isPivoting ? 'Recalibrating…' : "Didn't work? Pivot"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Live AI Pivot Branches */}
          {forensicCase.pivots && forensicCase.pivots.length > 0 && (
            <div className="px-6 py-4 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-4">
              {forensicCase.pivots.map((pivot) => (
                <div key={pivot.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-indigo-700 dark:text-indigo-400">
                    <span>Recalibrated pivot</span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400 truncate">
                      After: {pivot.failedStepTitle}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                    {pivot.newHypothesis}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {pivot.adjustedDiagnosis}
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-zinc-700 dark:text-zinc-300 pt-0.5">
                    {pivot.nextActions.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ol>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      <span className="font-medium">Verify: </span>
                      {pivot.verificationSignal}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          [
                            `Pivot Hypothesis: ${pivot.newHypothesis}`,
                            pivot.adjustedDiagnosis,
                            ...pivot.nextActions.map((a, idx) => `${idx + 1}. ${a}`),
                            `Verify: ${pivot.verificationSignal}`,
                          ].join('\n'),
                          'Pivot repair plan'
                        )
                      }
                      className="text-[11px] font-medium text-indigo-700 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Diagnostic Probe */}
      <section
        aria-label="Diagnostic Probe"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
            Diagnostic Probe
          </h2>
          <button
            type="button"
            onClick={() => onCopyText(forensicCase.diagnosticProbe.command, 'Diagnostic probe command')}
            className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
          >
            <Copy className="w-3 h-3" />
            Copy
          </button>
        </div>

        <div className="p-6 space-y-3">
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {forensicCase.diagnosticProbe.title} ·{' '}
            <span className="font-mono text-zinc-900 dark:text-zinc-200">
              {forensicCase.diagnosticProbe.tool}
            </span>
          </p>
          <pre className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto leading-relaxed">
            {forensicCase.diagnosticProbe.command}
          </pre>
          <div className="space-y-1.5 pt-1 text-xs leading-relaxed">
            <p className="text-zinc-600 dark:text-zinc-400">
              <span className="font-medium text-rose-600 dark:text-rose-400">Before: </span>
              {forensicCase.diagnosticProbe.beforeSignal}
            </p>
            <p className="text-zinc-600 dark:text-zinc-400">
              <span className="font-medium text-emerald-600 dark:text-emerald-400">After: </span>
              {forensicCase.diagnosticProbe.afterSignal}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Grounded Sources */}
      <section
        aria-label="Grounded Sources"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            Grounded Sources
          </h2>
          <span className="text-xs font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
            {safeSources.length}
          </span>
        </div>

        {safeSources.length === 0 ? (
          <p className="px-6 py-4 text-xs text-zinc-500 dark:text-zinc-400">
            No external web citations attached for this session.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {safeSources.map((src, idx) => (
              <li key={`${src.url}-${idx}`}>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-3 px-6 py-3.5 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug">
                      {src.title}
                    </p>
                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {src.sourceType ? `${src.sourceType} · ` : ''}
                      {getSafeHostname(src.url)}
                    </p>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 shrink-0 mt-0.5 transition-colors" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 5. Deep Forensics Telemetry (Collapsed by Default) */}
      <section
        aria-label="Deep Forensics Vault"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
      >
        <button
          type="button"
          onClick={() => setVaultOpen((v) => !v)}
          aria-expanded={vaultOpen}
          className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Deep Telemetry
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-2">
              Raw logs, fingerprint &amp; immunity rule
            </span>
          </div>
          {vaultOpen ? (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
          )}
        </button>

        {vaultOpen && (
          <div className="px-6 py-5 border-t border-zinc-200/80 dark:border-zinc-800 space-y-5">
            {/* Raw Evidence Extract */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Raw evidence ({forensicCase.deepVault.evidenceFormat})
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText(forensicCase.deepVault.rawEvidenceExtract, 'Raw evidence dump')}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                >
                  Copy
                </button>
              </div>
              <pre className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto leading-relaxed max-h-56">
                {forensicCase.deepVault.rawEvidenceExtract}
              </pre>
            </div>

            {/* System Fingerprint */}
            {forensicCase.deepVault.systemFingerprint.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  System fingerprint
                </h3>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border-t border-b border-zinc-100 dark:border-zinc-800/80">
                  {forensicCase.deepVault.systemFingerprint.map((fp) => (
                    <div
                      key={fp.label}
                      className="py-2 flex items-start justify-between gap-3 text-xs min-w-0"
                    >
                      <span className="text-zinc-500 dark:text-zinc-400 shrink-0">{fp.label}</span>
                      <span className="font-mono text-zinc-900 dark:text-zinc-100 text-right min-w-0 break-words">
                        {fp.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Secondary Damage Warnings */}
            {forensicCase.deepVault.secondaryDamageWarnings.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-amber-700 dark:text-amber-400 mb-2">
                  Secondary damage warnings
                </h3>
                <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 list-disc list-inside leading-relaxed">
                  {forensicCase.deepVault.secondaryDamageWarnings.map((warn, i) => (
                    <li key={i}>{warn}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Permanent Immunity Rule */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate">
                  Immunity rule — {forensicCase.deepVault.permanentImmunityRule.title}
                </h3>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                    {forensicCase.deepVault.permanentImmunityRule.kind}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onCopyText(
                        forensicCase.deepVault.permanentImmunityRule.ruleContent,
                        'Permanent Immunity Rule'
                      )
                    }
                    className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadImmunityRule}
                    aria-label="Download permanent immunity rule"
                    className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Save
                  </button>
                </div>
              </div>
              <pre className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto leading-relaxed">
                {forensicCase.deepVault.permanentImmunityRule.ruleContent}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
