import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ChevronDown, Loader2, ExternalLink, ArrowUp } from 'lucide-react';
import type { ChatMessage, ForensicCase } from '../types/forensics';
import { sanitizeExternalUrl } from '../utils/forensicsLogic';

interface CrimeSceneChatDrawerProps {
  forensicCase: ForensicCase;
  messages: ChatMessage[];
  isLoading: boolean;
  onSendMessage: (question: string) => void;
}

const SMART_CHIPS = [
  'Fix without rebooting or losing work',
  'Explain this in plain English',
  'Draft a blameless postmortem',
  'What part should I replace next?',
];

export function CrimeSceneChatDrawer({
  forensicCase,
  messages,
  isLoading,
  onSendMessage,
}: CrimeSceneChatDrawerProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (drawerOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [drawerOpen, messages.length, isLoading]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  function submitQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed || isLoading) return;
    setDrawerOpen(true);
    onSendMessage(trimmed);
    setInput('');
  }

  return (
    <div
      aria-label="Ask the Crime Scene Co-Pilot"
      className="fixed bottom-4 inset-x-4 z-30 pointer-events-none"
    >
      <div className="max-w-2xl mx-auto pointer-events-auto">
        {/* Expandable Clean Elevated Drawer */}
        {drawerOpen && (
          <div className="mb-2.5 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden transition-all duration-150">
            <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <MessageSquare className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate">
                  Ask the Crime Scene
                </span>
                <span className="font-mono text-zinc-400 dark:text-zinc-500 truncate">
                  · {forensicCase.caseId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                Collapse
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="px-4 pt-3 pb-2 flex flex-wrap gap-1.5">
              {SMART_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => submitQuestion(chip)}
                  disabled={isLoading}
                  className="px-2.5 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Messages Thread */}
            <div className="px-4 pb-4 pt-1 max-h-64 overflow-y-auto space-y-2.5">
              {messages.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                  Ask any follow-up locked to {forensicCase.caseId} or pick a prompt above.
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-zinc-100 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 ml-8'
                        : 'bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 mr-8'
                    }`}
                  >
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                      {msg.role === 'user' ? 'You' : 'AETHER-9'}
                    </p>
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-zinc-200/70 dark:border-zinc-800 flex flex-wrap gap-2.5">
                        {msg.sources.map((src, i) => {
                          const safe = sanitizeExternalUrl(src.url);
                          if (!safe) return null;
                          return (
                            <a
                              key={i}
                              href={safe}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {src.title}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
              {isLoading && (
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-2 mr-8">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Querying active case evidence…
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        )}

        {/* Sleek Floating Pill Command Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(input);
          }}
          className="flex items-center gap-2 bg-white/95 dark:bg-[#111113]/95 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 rounded-full shadow-lg px-2 py-1.5"
        >
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? 'Collapse Ask the Crime Scene drawer' : 'Expand Ask the Crime Scene drawer'}
            className="h-8 px-3 rounded-full text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">Ask the Crime Scene</span>
            <ArrowUp
              className={`w-3 h-3 transition-transform duration-150 ${
                drawerOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <label htmlFor="crime-scene-input" className="sr-only">
            Ask a follow-up question about this incident
          </label>
          <input
            id="crime-scene-input"
            type="text"
            value={input}
            onFocus={() => setDrawerOpen(true)}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${forensicCase.caseId}…`}
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-[13px] text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none px-1"
          />

          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            aria-label="Send crime scene question"
            className="h-8 w-8 rounded-full bg-zinc-950 hover:bg-zinc-800 dark:bg-zinc-50 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 disabled:opacity-35 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
