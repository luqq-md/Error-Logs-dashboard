import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Volume2, Check, RotateCcw, AlertTriangle, HelpCircle, X, Loader2 } from 'lucide-react';
import type { AudienceDepth, ForensicCase, VerificationStep } from '../types/forensics';

interface VoiceMechanicHudProps {
  isOpen: boolean;
  forensicCase: ForensicCase;
  depth: AudienceDepth;
  onClose: () => void;
  onCompleteStep: (stepId: string) => void;
  onTriggerPivot: (step: VerificationStep) => Promise<string | null>;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function VoiceMechanicHud({
  isOpen,
  forensicCase,
  depth,
  onClose,
  onCompleteStep,
  onTriggerPivot,
}: VoiceMechanicHudProps) {
  const steps = forensicCase.verificationChecklist;
  const completedIds = forensicCase.completedStepIds ?? [];
  const firstPendingIdx = steps.findIndex((s) => !completedIds.includes(s.id));

  const [stepIdx, setStepIdx] = useState(() => (firstPendingIdx >= 0 ? firstPendingIdx : 0));
  const [allCompleted, setAllCompleted] = useState(
    () => steps.length > 0 && firstPendingIdx === -1
  );
  const [isPivoting, setIsPivoting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [lastHeard, setLastHeard] = useState<string>('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const activeStep = steps[stepIdx] ?? steps[0] ?? null;

  const speakText = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  }, []);

  const readCurrentStep = useCallback(
    (idx: number) => {
      const target = steps[idx];
      if (!target) {
        speakText('All verification steps are complete. Your system should now be recovered.');
        return;
      }
      const instruction = depth === 'panic' ? target.panicAction : target.action;
      speakText(
        `Step ${target.stepNumber}: ${target.title}. ${instruction}. You will know it worked when: ${target.successSignal}. Say next when done, repeat, or didn't work to pivot.`
      );
    },
    [steps, depth, speakText]
  );

  const handleNext = useCallback(() => {
    if (!activeStep) return;
    onCompleteStep(activeStep.id);
    const nextIdx = stepIdx + 1;
    if (nextIdx < steps.length) {
      setAllCompleted(false);
      setStepIdx(nextIdx);
      readCurrentStep(nextIdx);
    } else {
      setAllCompleted(true);
      speakText('All verification steps checked off. Nice work.');
    }
  }, [activeStep, onCompleteStep, stepIdx, steps.length, readCurrentStep, speakText]);

  const handleExplainMore = useCallback(() => {
    if (!activeStep) return;
    speakText(
      `Here is why this step matters: ${forensicCase.verdict.panic} For step ${activeStep.stepNumber}, ${activeStep.panicAction}`
    );
  }, [activeStep, forensicCase.verdict.panic, speakText]);

  const handleDidntWork = useCallback(async () => {
    if (!activeStep || isPivoting) return;
    setIsPivoting(true);
    speakText('Understood. Recalibrating a new repair path now.');
    try {
      const pivotSummary = await onTriggerPivot(activeStep);
      if (pivotSummary) {
        speakText(`New recovery path ready. ${pivotSummary}`);
      }
    } finally {
      setIsPivoting(false);
    }
  }, [activeStep, isPivoting, onTriggerPivot, speakText]);

  const handlersRef = useRef({
    stepIdx,
    handleNext,
    readCurrentStep,
    handleExplainMore,
    handleDidntWork,
  });
  handlersRef.current = {
    stepIdx,
    handleNext,
    readCurrentStep,
    handleExplainMore,
    handleDidntWork,
  };

  useEffect(() => {
    if (!isOpen) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
      setIsListening(false);
      setIsSpeaking(false);
      return;
    }

    const latestPendingIdx = steps.findIndex((s) => !completedIds.includes(s.id));
    const targetIdx = latestPendingIdx >= 0 ? latestPendingIdx : 0;
    const isAlreadyDone = steps.length > 0 && latestPendingIdx === -1;
    setStepIdx(targetIdx);
    setAllCompleted(isAlreadyDone);

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

    setSpeechSupported(Boolean(SpeechRecognitionCtor));
    if (isAlreadyDone) {
      speakText('All verification steps are complete. Your system should now be recovered.');
    } else {
      readCurrentStep(targetIdx);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function toggleVoiceListener() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setSpeechSupported(false);
      return;
    }

    try {
      const rec = new SpeechRecognitionCtor();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = 'en-US';

      rec.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript?.trim().toLowerCase() ?? '';
        if (!transcript) return;
        setLastHeard(transcript);

        if (transcript.includes('next') || transcript.includes('done')) {
          handlersRef.current.handleNext();
        } else if (transcript.includes('repeat')) {
          handlersRef.current.readCurrentStep(handlersRef.current.stepIdx);
        } else if (transcript.includes('explain')) {
          handlersRef.current.handleExplainMore();
        } else if (
          transcript.includes("didn't work") ||
          transcript.includes('did not work') ||
          transcript.includes('pivot')
        ) {
          void handlersRef.current.handleDidntWork();
        }
      };

      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setSpeechSupported(false);
      setIsListening(false);
    }
  }

  if (!isOpen || !activeStep) return null;

  return (
    <aside
      aria-label="Hands-Free Voice Mechanic Co-Pilot"
      className="fixed bottom-20 right-4 left-4 sm:left-auto sm:w-[410px] z-40 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
            {[0, 1, 2, 3].map((bar) => (
              <span
                key={bar}
                className={`w-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400 ${
                  isSpeaking || isListening ? 'animate-voice-bar' : 'opacity-40'
                }`}
                style={{
                  height: isSpeaking || isListening ? '13px' : '5px',
                  animationDelay: `${bar * 140}ms`,
                }}
              />
            ))}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 truncate">
              Voice Mechanic
            </p>
            <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
              Step {stepIdx + 1} of {steps.length} · {isListening ? 'Listening' : isSpeaking ? 'Speaking' : 'Ready'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Voice Mechanic"
          className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-1 rounded-md transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3.5">
        {allCompleted ? (
          <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 space-y-1.5">
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              All {steps.length} verification steps completed
            </p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
              Your checklist is fully verified. Mark the incident resolved from Actions or restart from Step 1 to review.
            </p>
          </div>
        ) : (
          <div>
            <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
              {activeStep.title}
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 leading-relaxed">
              {depth === 'panic' ? activeStep.panicAction : activeStep.action}
            </p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-2">
              Confirm: {activeStep.successSignal}
            </p>
          </div>
        )}

        {lastHeard && (
          <p className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 rounded-lg px-2.5 py-1">
            Heard: &ldquo;{lastHeard}&rdquo;
          </p>
        )}

        {!speechSupported && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Voice commands unavailable in this browser — use the controls below.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={allCompleted ? onClose : handleNext}
            className="px-3 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {allCompleted ? 'Finish & Close' : stepIdx === steps.length - 1 ? 'Complete Final Step' : 'Done / Next'}
          </button>

          <button
            type="button"
            onClick={() => readCurrentStep(stepIdx)}
            className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Repeat Step
          </button>

          <button
            type="button"
            onClick={handleExplainMore}
            className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Explain More
          </button>

          <button
            type="button"
            onClick={() => void handleDidntWork()}
            disabled={isPivoting}
            className="px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 disabled:opacity-50 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {isPivoting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            {isPivoting ? 'Pivoting…' : "Didn't Work"}
          </button>
        </div>

        <div className="flex items-center justify-between pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={toggleVoiceListener}
            disabled={!speechSupported}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
              isListening
                ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            {isListening ? 'Listening…' : 'Enable Voice Commands'}
          </button>
          <button
            type="button"
            onClick={() => {
              setAllCompleted(false);
              setStepIdx(0);
              readCurrentStep(0);
            }}
            aria-label="Restart steps"
            className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Step 1
          </button>
        </div>
      </div>
    </aside>
  );
}
