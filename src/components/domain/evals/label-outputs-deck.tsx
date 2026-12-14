'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ChevronRight, SkipForward, X } from 'lucide-react';
import type { HumanLabelValue } from '@gfp/core';
import { saveHumanLabel } from '@/lib/actions/labels';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';

export interface LabelableAttemptItem {
  id: string;
  runNumber: number;
  actualOutput: string;
  versionNumber: number;
  testCaseName: string;
  inputText: string;
  expectedCriteria: string;
}

interface LabelOutputsDeckProps {
  promptId: string;
  labelableAttempts: LabelableAttemptItem[];
  labelByAttemptId: Record<string, HumanLabelValue>;
  onLabelSaved: (attemptId: string, label: HumanLabelValue) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[role="dialog"]'));
}

export function LabelOutputsDeck({
  promptId,
  labelableAttempts,
  labelByAttemptId,
  onLabelSaved,
}: LabelOutputsDeckProps) {
  const router = useRouter();
  const [filterMode, setFilterMode] = useState<'unlabeled' | 'all'>('unlabeled');
  const [cardIndex, setCardIndex] = useState(0);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [isSavingLabel, startLabelTransition] = useTransition();

  const labeledCount = useMemo(
    () => Object.keys(labelByAttemptId).length,
    [labelByAttemptId]
  );

  const visibleCards = useMemo(() => {
    if (filterMode === 'all') return labelableAttempts;
    return labelableAttempts.filter((item) => !labelByAttemptId[item.id]);
  }, [filterMode, labelByAttemptId, labelableAttempts]);

  const safeIndex =
    visibleCards.length === 0 ? 0 : Math.min(cardIndex, visibleCards.length - 1);
  const activeCard = visibleCards[safeIndex] ?? null;
  const activeLabel = activeCard ? labelByAttemptId[activeCard.id] : undefined;
  const targetProgressPct = Math.min(100, Math.round((labeledCount / 40) * 100));

  const handleSaveLabel = useCallback(
    (label: HumanLabelValue) => {
      if (!activeCard || isSavingLabel) return;
      const attemptId = activeCard.id;
      setLabelError(null);

      startLabelTransition(async () => {
        try {
          await saveHumanLabel({ attemptId, label, promptId });
          onLabelSaved(attemptId, label);
          if (filterMode === 'all' && safeIndex + 1 < visibleCards.length) {
            setCardIndex((prev) => prev + 1);
          }
          router.refresh();
        } catch (err) {
          setLabelError(err instanceof Error ? err.message : 'Failed to save label');
        }
      });
    },
    [activeCard, filterMode, isSavingLabel, onLabelSaved, promptId, router, safeIndex, visibleCards.length]
  );

  const handleSkip = useCallback(() => {
    if (visibleCards.length <= 1) return;
    setCardIndex((prev) => (prev + 1) % visibleCards.length);
  }, [visibleCards.length]);

  useEffect(() => {
    if (!activeCard) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      const key = event.key.toLowerCase();
      if (key === 'p') {
        event.preventDefault();
        handleSaveLabel('pass');
      } else if (key === 'f') {
        event.preventDefault();
        handleSaveLabel('fail');
      } else if (key === 's') {
        event.preventDefault();
        handleSkip();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCard, handleSaveLabel, handleSkip]);

  return (
    <section className="panel border-white/10 p-4 md:p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="type-h3 text-zinc-100">Labelled Outputs</h2>
          <p className="type-small text-zinc-400">
            Grade model replies against the expected criteria. Your labels are used to check
            agreement with the AI judge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10 type-label">
            <button
              type="button"
              onClick={() => {
                setFilterMode('unlabeled');
                setCardIndex(0);
              }}
              className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
                filterMode === 'unlabeled'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Unlabeled
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setCardIndex(0);
              }}
              className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
                filterMode === 'all'
                  ? 'bg-bg-card text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              All ({labelableAttempts.length})
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between type-small">
          <span className="text-zinc-300">Calibration sample progress</span>
          <span className="type-number text-xs text-zinc-200 font-semibold">
            {labeledCount} / 40 recommended labels
          </span>
        </div>
        <Progress
          value={targetProgressPct}
          className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-emerald-500"
        />
      </div>

      {labelError && (
        <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
          <AlertDescription className="type-small text-rose-200">{labelError}</AlertDescription>
        </Alert>
      )}

      {labelableAttempts.length === 0 ? (
        <div className="border-t border-white/10 pt-6 text-center space-y-3">
          <p className="type-small text-zinc-400">
            No saved model outputs yet. Run at least one evaluation in Tests before labeling outputs.
          </p>
          <Link href={`/dashboard/prompts/${promptId}/tests`} className="btn-primary">
            Go to Tests
          </Link>
        </div>
      ) : !activeCard ? (
        <div className="border-t border-white/10 pt-6 text-center space-y-3">
          <p className="type-small text-zinc-300">
            All {labelableAttempts.length} saved attempts are labeled.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilterMode('all');
              setCardIndex(0);
            }}
            className="btn-secondary"
          >
            Review all labeled attempts
          </button>
        </div>
      ) : (
        <div className="border-t border-white/10 pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="type-small font-semibold text-zinc-100">
                {activeCard.testCaseName}
              </span>
              <span className="font-mono text-xs bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-md tabular-nums">
                v{activeCard.versionNumber} · Run #{activeCard.runNumber}
              </span>
              {activeLabel ? (
                <span
                  className={`type-label px-2 py-0.5 rounded-md border font-semibold ${
                    activeLabel === 'pass'
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                  }`}
                >
                  Labelled: {activeLabel}
                </span>
              ) : (
                <span className="type-label px-2 py-0.5 rounded-md border bg-bg-panel border-white/10 text-zinc-400">
                  Unlabeled
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono text-xs text-zinc-400 tabular-nums">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setCardIndex((prev) => Math.max(0, prev - 1))}
                aria-label="Previous attempt"
                className="btn-ghost px-2.5 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <span>
                {safeIndex + 1} of {visibleCards.length}
              </span>
              <button
                type="button"
                disabled={safeIndex >= visibleCards.length - 1}
                onClick={() =>
                  setCardIndex((prev) => Math.min(visibleCards.length - 1, prev + 1))
                }
                aria-label="Next attempt"
                className="btn-ghost px-2.5 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-bg-panel border border-white/10 rounded-lg p-4 space-y-1.5">
              <div className="type-label text-zinc-400">Input</div>
              <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                {activeCard.inputText}
              </pre>
            </div>
            <div className="bg-bg-panel border border-white/10 rounded-lg p-4 space-y-1.5">
              <div className="type-label text-zinc-400">Expected criteria</div>
              <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                {activeCard.expectedCriteria}
              </pre>
            </div>
          </div>

          <div className="bg-bg-panel border border-white/10 rounded-lg p-4 space-y-1.5">
            <div className="type-label text-zinc-400">Actual output</div>
            <pre className="font-mono text-xs text-zinc-100 whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
              {activeCard.actualOutput}
            </pre>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isSavingLabel}
                onClick={() => handleSaveLabel('pass')}
                className="inline-flex items-center justify-center gap-2 min-h-11 md:min-h-9 px-4 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20 font-semibold type-small btn-interactive disabled:opacity-50"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>Pass (P)</span>
              </button>
              <button
                type="button"
                disabled={isSavingLabel}
                onClick={() => handleSaveLabel('fail')}
                className="btn-danger btn-interactive disabled:opacity-50"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
                <span>Fail (F)</span>
              </button>
              <button
                type="button"
                disabled={isSavingLabel || visibleCards.length <= 1}
                onClick={handleSkip}
                className="btn-secondary btn-interactive disabled:opacity-50"
              >
                <SkipForward className="w-4 h-4" strokeWidth={1.5} />
                <span>Skip (S)</span>
              </button>
            </div>

            <span className="text-xs text-zinc-400">
              Keyboard shortcuts:{' '}
              <kbd className="font-mono text-xs px-1.5 py-0.5 rounded bg-bg-panel border border-white/10 text-zinc-200">
                P
              </kbd>{' '}
              Pass ·{' '}
              <kbd className="font-mono text-xs px-1.5 py-0.5 rounded bg-bg-panel border border-white/10 text-zinc-200">
                F
              </kbd>{' '}
              Fail ·{' '}
              <kbd className="font-mono text-xs px-1.5 py-0.5 rounded bg-bg-panel border border-white/10 text-zinc-200">
                S
              </kbd>{' '}
              Skip
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
