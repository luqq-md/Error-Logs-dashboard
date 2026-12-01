import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Command,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { AudienceDepth, ForensicCase } from '../types/forensics';
import { LIVE_DEMOS, type DemoPreset } from '../data/demos';

interface CommandPaletteModalProps {
  isOpen: boolean;
  theme: 'light' | 'dark';
  depth: AudienceDepth;
  vaultCases: ForensicCase[];
  onClose: () => void;
  onStartNewScan: () => void;
  onOpenVault: () => void;
  onToggleTheme: () => void;
  onChangeDepth: (depth: AudienceDepth) => void;
  onLaunchDemo: (demo: DemoPreset) => void;
  onOpenCase: (caseId: string) => void;
}

interface PaletteEntry {
  id: string;
  group: 'Actions' | 'Saved Cases' | 'Live Scenarios';
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
}

export function CommandPaletteModal({
  isOpen,
  theme,
  depth,
  vaultCases,
  onClose,
  onStartNewScan,
  onOpenVault,
  onToggleTheme,
  onChangeDepth,
  onLaunchDemo,
  onOpenCase,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const allEntries = useMemo<PaletteEntry[]>(() => {
    const actions: PaletteEntry[] = [
      {
        id: 'act-new-scan',
        group: 'Actions',
        title: 'Start New Forensic Scan',
        subtitle: 'Open the Omni-Sense intake portal',
        keywords: 'new scan intake analyze paste upload',
        run: onStartNewScan,
      },
      {
        id: 'act-vault',
        group: 'Actions',
        title: `Open Case Vault (${vaultCases.length})`,
        subtitle: 'Browse, search, export, or import diagnosed incidents',
        keywords: 'vault history archive saved cases import export',
        run: onOpenVault,
      },
      {
        id: 'act-theme',
        group: 'Actions',
        title: theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode',
        subtitle: 'Toggle Studio Light / Graphite Dark workspace theme',
        keywords: 'theme dark light appearance color mode',
        run: onToggleTheme,
      },
      ...(
        [
          { key: 'panic', label: 'Panic Mode (Plain English)' },
          { key: 'engineer', label: 'Engineer Mode (Deep Technical)' },
          { key: 'exec', label: 'Exec Mode (Status Brief)' },
        ] as const
      )
        .filter((d) => d.key !== depth)
        .map((d) => ({
          id: `act-depth-${d.key}`,
          group: 'Actions' as const,
          title: `Switch Audience Depth to ${d.label}`,
          subtitle: 'Dynamically re-render explanations without losing state',
          keywords: `depth mode ${d.key} ${d.label}`,
          run: () => onChangeDepth(d.key),
        })),
    ];

    const saved: PaletteEntry[] = vaultCases.slice(0, 8).map((c) => ({
      id: `case-${c.caseId}`,
      group: 'Saved Cases',
      title: `${c.caseId} — ${c.title}`,
      subtitle: `${c.domain} · ${c.severity} · ${c.status}`,
      keywords: `${c.caseId} ${c.title} ${c.domain} ${c.stackBadge} ${c.status}`,
      run: () => onOpenCase(c.caseId),
    }));

    const demos: PaletteEntry[] = LIVE_DEMOS.map((demo) => ({
      id: `demo-${demo.id}`,
      group: 'Live Scenarios',
      title: demo.shortLabel,
      subtitle: `${demo.domainLabel} · ${demo.tagLine}`,
      keywords: `${demo.shortLabel} ${demo.domainLabel} ${demo.tagLine}`,
      run: () => onLaunchDemo(demo),
    }));

    return [...actions, ...saved, ...demos];
  }, [
    theme,
    depth,
    vaultCases,
    onStartNewScan,
    onOpenVault,
    onToggleTheme,
    onChangeDepth,
    onLaunchDemo,
    onOpenCase,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries;
    return allEntries.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [allEntries, query]);

  const clampedIndex = Math.min(selectedIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter') {
        const chosen = filtered[clampedIndex];
        if (chosen) {
          e.preventDefault();
          onClose();
          chosen.run();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, clampedIndex, onClose]);

  if (!isOpen) return null;

  const groupedOrder: PaletteEntry['group'][] = ['Actions', 'Saved Cases', 'Live Scenarios'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/45 dark:bg-black/70 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
    >
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <label htmlFor="command-palette-search" className="sr-only">
            Search commands, saved cases, or diagnostic scenarios
          </label>
          <input
            ref={inputRef}
            id="command-palette-search"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to scenario, saved case, or command…"
            className="flex-1 min-w-0 bg-transparent text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto py-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No matching commands or cases for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            groupedOrder.map((groupName) => {
              const items = filtered.filter((entry) => entry.group === groupName);
              if (items.length === 0) return null;

              return (
                <div key={groupName} className="mb-2 last:mb-0">
                  <p className="px-4 py-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                    {groupName}
                  </p>
                  {items.map((item) => {
                    const flatIdx = filtered.indexOf(item);
                    const isSelected = flatIdx === clampedIndex;
                    const Icon =
                      item.id === 'act-new-scan'
                        ? Plus
                        : item.id === 'act-vault'
                          ? Archive
                          : item.id === 'act-theme'
                            ? theme === 'light'
                              ? Moon
                              : Sun
                            : item.group === 'Live Scenarios'
                              ? Sparkles
                              : Command;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => {
                          onClose();
                          item.run();
                        }}
                        className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-50'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">{item.title}</p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
          <span>↑↓ navigate · ↵ select</span>
          <span>ESC close</span>
        </div>
      </div>
    </div>
  );
}
