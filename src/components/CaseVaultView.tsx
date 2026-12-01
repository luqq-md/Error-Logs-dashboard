import { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  ArrowUpRight,
  Plus,
  Download,
  Upload,
  X,
} from 'lucide-react';
import type { ForensicCase } from '../types/forensics';
import { filterVaultCases, parseImportedCasesJson } from '../utils/forensicsLogic';

interface CaseVaultViewProps {
  cases: ForensicCase[];
  onOpenCase: (caseId: string) => void;
  onToggleStatus: (caseId: string) => void;
  onDeleteCase: (caseId: string) => void;
  onImportCases?: (imported: ForensicCase[]) => void;
  onNotify?: (tone: 'info' | 'success' | 'warn' | 'error', message: string) => void;
  onStartNewScan: () => void;
}

export function CaseVaultView({
  cases,
  onOpenCase,
  onToggleStatus,
  onDeleteCase,
  onImportCases,
  onNotify,
  onStartNewScan,
}: CaseVaultViewProps) {
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Open' | 'Resolved'>('ALL');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const domains = useMemo(() => {
    const unique = Array.from(new Set(cases.map((c) => c.domain)));
    return ['ALL', ...unique];
  }, [cases]);

  const effectiveDomainFilter = domains.includes(domainFilter) ? domainFilter : 'ALL';

  const filtered = useMemo(
    () => filterVaultCases(cases, query, effectiveDomainFilter, statusFilter),
    [cases, query, effectiveDomainFilter, statusFilter]
  );

  function handleExportVault() {
    if (cases.length === 0) return;
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        cases,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether9-case-vault-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.('success', `Exported ${cases.length} case${cases.length === 1 ? '' : 's'} to JSON.`);
  }

  async function handleImportFile(file: File) {
    try {
      const raw = await file.text();
      const parsed = parseImportedCasesJson(raw);
      onImportCases?.(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to import JSON file.';
      onNotify?.('error', msg);
    }
  }

  const openCount = cases.filter((c) => c.status === 'Open').length;
  const resolvedCount = cases.filter((c) => c.status === 'Resolved').length;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Case Vault
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
            Reopen any diagnosed incident with its blast graph, fix kits, differential matrix, and verification progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onImportCases && (
            <>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input
                ref={importInputRef}
                data-testid="vault-import-input"
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleImportFile(file);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
            </>
          )}
          {cases.length > 0 && (
            <button
              type="button"
              onClick={handleExportVault}
              data-testid="vault-export-btn"
              className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          )}
          <button
            type="button"
            onClick={onStartNewScan}
            className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Scan
          </button>
        </div>
      </div>

      {/* Search, Status & Domain Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <label htmlFor="vault-search" className="sr-only">
              Search saved forensic cases
            </label>
            <input
              id="vault-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Case ID, stack, error code, or verdict…"
              className="w-full bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none rounded-lg pl-9 pr-8 py-2 text-xs text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter by case status"
            className="inline-flex items-center p-0.5 bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-lg self-start"
          >
            {(
              [
                { key: 'ALL', label: `All (${cases.length})` },
                { key: 'Open', label: `Open (${openCount})` },
                { key: 'Resolved', label: `Resolved (${resolvedCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                aria-pressed={statusFilter === opt.key}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === opt.key
                    ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {domains.map((dom) => {
            const active = effectiveDomainFilter === dom;
            return (
              <button
                key={dom}
                type="button"
                onClick={() => setDomainFilter(dom)}
                className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                    : 'bg-white dark:bg-[#111113] border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                {dom === 'ALL' ? 'All Domains' : dom}
              </button>
            );
          })}
        </div>
      </div>

      {/* Vault List or Empty State */}
      {cases.length === 0 ? (
        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-14 text-center space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
          <Archive className="w-7 h-7 text-zinc-400 dark:text-zinc-600 mx-auto" />
          <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
            No cases archived yet
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
            Run an analysis, launch a diagnostic scenario, or import an exported JSON dossier—every incident is automatically preserved in your local Case Vault.
          </p>
          <button
            type="button"
            onClick={onStartNewScan}
            className="mt-2 px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg transition-colors cursor-pointer"
          >
            Start First Scan
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center space-y-2.5 text-xs text-zinc-500 dark:text-zinc-400">
          <p>
            No cases match{query ? ` “${query}”` : ''} with current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDomainFilter('ALL');
              setStatusFilter('ALL');
            }}
            className="text-zinc-950 dark:text-zinc-100 font-medium underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl divide-y divide-zinc-200/80 dark:divide-zinc-800 overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
          {filtered.map((item) => {
            const sevColor =
              item.severity === 'P0 CRITICAL'
                ? 'text-rose-600 dark:text-rose-400'
                : item.severity === 'P1 HIGH'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-zinc-600 dark:text-zinc-400';

            return (
              <div
                key={item.caseId}
                className="p-5 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <span className="text-zinc-900 dark:text-zinc-100 font-medium">
                      {item.caseId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.domain}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${sevColor}`}>{item.severity}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h2 className="text-sm sm:text-[15px] font-semibold text-zinc-950 dark:text-zinc-50 leading-snug">
                    {item.title}
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-1">
                    {item.verdict.engineer}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleStatus(item.caseId)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      item.status === 'Resolved'
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    {item.status === 'Resolved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    )}
                    {item.status}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCase(item.caseId)}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Open Case
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteCase(item.caseId)}
                    aria-label={`Delete ${item.caseId}`}
                    className="p-2 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
