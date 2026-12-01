import { useState } from 'react';
import {
  Copy,
  Download,
  Columns2,
  Rows2,
  RotateCcw,
  FlaskConical,
} from 'lucide-react';
import type { AudienceDepth, ForensicCase } from '../types/forensics';
import { buildFixKitArtifact } from '../utils/forensicsLogic';

interface FixStudioProps {
  forensicCase: ForensicCase;
  depth: AudienceDepth;
  onCopyText: (text: string, label: string) => void;
  onDownloadComplete: (fileName: string) => void;
}

type TierKey = 'emergency' | 'permanent' | 'nuclear';

export function FixStudio({
  forensicCase,
  depth,
  onCopyText,
  onDownloadComplete,
}: FixStudioProps) {
  const [activeTier, setActiveTier] = useState<TierKey>('emergency');
  const [diffView, setDiffView] = useState<'unified' | 'split'>('unified');
  const [showFixture, setShowFixture] = useState(false);

  const tier = forensicCase.fixTiers[activeTier];
  const artifact = buildFixKitArtifact(forensicCase, activeTier);

  function handleDownloadKit() {
    const blob = new Blob([artifact.content], { type: artifact.mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = artifact.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onDownloadComplete(artifact.fileName);
  }

  const tierTabs: { key: TierKey; label: string }[] = [
    { key: 'emergency', label: 'Quick Fix' },
    { key: 'permanent', label: 'Permanent Cure' },
    { key: 'nuclear', label: 'Safe Reset' },
  ];

  const primaryCopyContent = artifact.content;

  return (
    <section
      aria-label="3-Tier Fix Studio"
      className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
    >
      {/* Header + Segmented Tier Switcher */}
      <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          Remediation Studio
        </h2>

        <div
          role="tablist"
          aria-label="Remediation Tiers"
          className="inline-flex items-center p-0.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg"
        >
          {tierTabs.map((t) => {
            const selected = activeTier === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setActiveTier(t.key);
                  setShowFixture(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="p-6 space-y-6">
        {/* Tier Summary + Right-Aligned Copy & Download Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{tier.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{tier.estimatedTime}</span>
              <span aria-hidden="true">·</span>
              <span>Risk: {tier.riskLevel}</span>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
              {tier.summary[depth]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start max-w-full">
            <button
              type="button"
              onClick={() => onCopyText(primaryCopyContent, `${tier.title} script`)}
              className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy
            </button>
            <button
              type="button"
              data-testid="download-fix-kit-btn"
              onClick={handleDownloadKit}
              title={`Download executable fix kit (${artifact.fileName})`}
              className="px-3.5 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer max-w-full min-w-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Download {artifact.fileName}</span>
            </button>
          </div>
        </div>

        {/* 1. Code Diff + Test Fixture */}
        {tier.diff && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300 truncate">
                {tier.diff.filePath}
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setDiffView('unified')}
                    className={`px-2 py-1 text-[11px] font-medium rounded inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      diffView === 'unified'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Rows2 className="w-3 h-3" />
                    Unified
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiffView('split')}
                    className={`px-2 py-1 text-[11px] font-medium rounded inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      diffView === 'split'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    Split
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(artifact.content, 'Git patch diff')}
                  className="px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50 border border-zinc-200 dark:border-zinc-800 rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3 h-3" />
                  Copy Patch
                </button>
              </div>
            </div>

            {diffView === 'unified' ? (
              <div className="rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 overflow-x-auto font-mono text-xs leading-6">
                {tier.diff.lines.map((line, idx) => {
                  const rowBg =
                    line.type === 'added'
                      ? 'bg-emerald-500/10 dark:bg-emerald-500/12 text-emerald-900 dark:text-emerald-200'
                      : line.type === 'removed'
                        ? 'bg-rose-500/10 dark:bg-rose-500/12 text-rose-900 dark:text-rose-200'
                        : 'text-zinc-700 dark:text-zinc-300';
                  const prefix = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                  return (
                    <div key={idx} className={`px-3.5 py-0.5 flex items-start gap-3 ${rowBg}`}>
                      <span className="w-8 text-right text-[11px] text-zinc-400 dark:text-zinc-600 tabular-nums shrink-0 select-none">
                        {line.oldLine ?? line.newLine ?? ''}
                      </span>
                      <span className="w-3 shrink-0 select-none font-semibold opacity-80">
                        {prefix}
                      </span>
                      <div className="flex-1 min-w-0">
                        <span className="whitespace-pre">{line.content}</span>
                        {line.annotation && (
                          <p className="text-[11px] font-sans text-zinc-500 dark:text-zinc-400 mt-0.5 pb-1">
                            Note: {line.annotation}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 overflow-hidden font-mono text-xs leading-6 divide-y md:divide-y-0 md:divide-x divide-zinc-200/80 dark:divide-zinc-800">
                <div className="min-w-0 overflow-x-auto">
                  <div className="px-3.5 py-1.5 bg-zinc-100/80 dark:bg-zinc-900/70 border-b border-zinc-200/80 dark:border-zinc-800 text-[11px] font-sans font-medium text-rose-700 dark:text-rose-400">
                    Before
                  </div>
                  {tier.diff.lines
                    .filter((l) => l.type !== 'added')
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className={`px-3.5 py-0.5 whitespace-pre ${
                          line.type === 'removed'
                            ? 'bg-rose-500/10 dark:bg-rose-500/12 text-rose-900 dark:text-rose-200'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <span className="inline-block w-7 text-[11px] text-zinc-400 dark:text-zinc-600 tabular-nums">
                          {line.oldLine ?? ''}
                        </span>
                        {line.content}
                      </div>
                    ))}
                </div>
                <div className="min-w-0 overflow-x-auto">
                  <div className="px-3.5 py-1.5 bg-zinc-100/80 dark:bg-zinc-900/70 border-b border-zinc-200/80 dark:border-zinc-800 text-[11px] font-sans font-medium text-emerald-700 dark:text-emerald-400">
                    After
                  </div>
                  {tier.diff.lines
                    .filter((l) => l.type !== 'removed')
                    .map((line, idx) => (
                      <div
                        key={idx}
                        className={`px-3.5 py-0.5 whitespace-pre ${
                          line.type === 'added'
                            ? 'bg-emerald-500/10 dark:bg-emerald-500/12 text-emerald-900 dark:text-emerald-200'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <span className="inline-block w-7 text-[11px] text-zinc-400 dark:text-zinc-600 tabular-nums">
                          {line.newLine ?? ''}
                        </span>
                        {line.content}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {tier.testFixture && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowFixture((v) => !v)}
                  aria-expanded={showFixture}
                  className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  {showFixture
                    ? 'Hide regression test fixture'
                    : `View ${tier.testFixture.framework} regression fixture (${tier.testFixture.fileName})`}
                </button>
                {showFixture && (
                  <div className="mt-2.5 rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
                    <div className="px-4 py-2 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between text-xs">
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">
                        {tier.testFixture.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => onCopyText(tier.testFixture!.code, 'Test fixture')}
                        className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                    <pre className="p-4 text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto leading-6">
                      {tier.testFixture.code}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. CLI / PowerShell / SQL / Bash Commands */}
        {tier.commands && tier.commands.length > 0 && (
          <div className="space-y-4">
            {tier.commands.map((cmd, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-zinc-50 dark:bg-[#0B0B0E] border border-zinc-200/80 dark:border-zinc-800 overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {cmd.label}
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500 shrink-0">
                      · {cmd.shell}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopyText(cmd.command, cmd.label)}
                    className="px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 rounded inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono text-zinc-800 dark:text-zinc-200 overflow-x-auto leading-6">
                  {cmd.command}
                </pre>
                {cmd.rollbackCommand && (
                  <div className="px-4 py-2.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white/60 dark:bg-zinc-900/40">
                    <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 min-w-0">
                      <RotateCcw className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="font-mono truncate">Rollback: {cmd.rollbackCommand}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCopyText(cmd.rollbackCommand!, 'Rollback command')}
                      className="font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                    >
                      Copy rollback
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* 3. Hardware / BIOS / Automotive Diagnostic Matrix */}
        {tier.hardwareGuide && (
          <div className="space-y-4">
            {tier.hardwareGuide.menuTrail && (
              <div className="pb-3 border-b border-zinc-100 dark:border-zinc-800/80 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400 block mb-1">
                  Navigation / physical sequence
                </span>
                <p className="font-mono text-zinc-900 dark:text-zinc-100 leading-relaxed">
                  {tier.hardwareGuide.menuTrail}
                </p>
              </div>
            )}

            <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 px-3.5 font-medium">Component</th>
                    <th className="py-2.5 px-3.5 font-medium">Signal / State</th>
                    <th className="py-2.5 px-3.5 font-medium">Meaning</th>
                    <th className="py-2.5 px-3.5 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {tier.hardwareGuide.matrix.map((row, idx) => (
                    <tr
                      key={idx}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      <td className="py-3 px-3.5 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {row.target}
                      </td>
                      <td className="py-3 px-3.5 font-mono text-amber-700 dark:text-amber-400">
                        {row.signalOrState}
                      </td>
                      <td className="py-3 px-3.5 text-zinc-600 dark:text-zinc-400">
                        {row.meaning}
                      </td>
                      <td className="py-3 px-3.5 text-emerald-700 dark:text-emerald-400">
                        {row.action}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
