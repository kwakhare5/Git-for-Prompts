'use client';

import { useId } from 'react';
import type { BisectStep, CompareVerdict, KappaBand } from '@gfp/core';
import { cn } from '@/lib/utils';
import { KAPPA_BAND_META, VerdictBadge, formatPercent, formatSignedPoints } from './eval-ui';

const VERDICT_PALETTE: Record<
  CompareVerdict,
  { stroke: string; fill: string; textClass: string; label: string }
> = {
  BETTER: {
    stroke: '#10b981',
    fill: '#10b981',
    textClass: 'text-emerald-300',
    label: 'Better',
  },
  WORSE: {
    stroke: '#ef4444',
    fill: '#ef4444',
    textClass: 'text-red-300',
    label: 'Worse',
  },
  UNRELIABLE: {
    stroke: '#f97316',
    fill: '#f97316',
    textClass: 'text-orange-300',
    label: 'Unreliable',
  },
  CANT_TELL: {
    stroke: '#a1a1aa',
    fill: '#a1a1aa',
    textClass: 'text-zinc-300',
    label: "Can't tell",
  },
};

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export interface BootstrapForestPlotProps {
  gapPoints: number;
  ciLow: number;
  ciHigh: number;
  verdict: CompareVerdict;
  className?: string;
}

/**
 * 0-centered horizontal bootstrap confidence interval SVG plot.
 */
export function BootstrapForestPlot({
  gapPoints,
  ciLow,
  ciHigh,
  verdict,
  className,
}: BootstrapForestPlotProps) {
  const safeGap = safeFinite(gapPoints);
  const rawLow = safeFinite(ciLow, safeGap);
  const rawHigh = safeFinite(ciHigh, safeGap);
  const low = Math.min(rawLow, rawHigh);
  const high = Math.max(rawLow, rawHigh);

  const extent = Math.max(Math.abs(low), Math.abs(high), Math.abs(safeGap), 5);
  const maxAbs = Math.min(100, Math.max(10, Math.ceil(extent / 10) * 10));

  const viewWidth = 400;
  const viewHeight = 56;
  const padX = 20;
  const plotWidth = viewWidth - padX * 2;
  const centerY = 26;

  const toX = (pts: number) => {
    const clamped = Math.max(-maxAbs, Math.min(maxAbs, pts));
    return padX + ((clamped + maxAbs) / (maxAbs * 2)) * plotWidth;
  };

  const xZero = toX(0);
  const xLow = toX(low);
  const xHigh = toX(high);
  const xPoint = toX(safeGap);
  const palette = VERDICT_PALETTE[verdict];

  const summary = `Verdict ${palette.label}: ${formatSignedPoints(safeGap)} percentage points, 95% confidence interval from ${formatSignedPoints(low)} to ${formatSignedPoints(high)} percentage points.`;

  return (
    <div className={cn('w-full space-y-1.5', className)}>
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label={summary}
        className="w-full h-14 overflow-hidden"
      >
        {/* Horizontal axis track */}
        <line
          x1={padX}
          y1={centerY}
          x2={viewWidth - padX}
          y2={centerY}
          stroke="rgba(255, 255, 255, 0.12)"
          strokeWidth={1.5}
        />

        {/* Zero vertical dashed reference line */}
        <line
          x1={xZero}
          y1={6}
          x2={xZero}
          y2={centerY + 18}
          stroke="rgba(255, 255, 255, 0.28)"
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />

        {/* 95% CI horizontal range bar */}
        <line
          x1={xLow}
          y1={centerY}
          x2={xHigh}
          y2={centerY}
          stroke={palette.stroke}
          strokeWidth={4}
          strokeLinecap="round"
        />

        {/* CI end caps */}
        <line
          x1={xLow}
          y1={centerY - 6}
          x2={xLow}
          y2={centerY + 6}
          stroke={palette.stroke}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <line
          x1={xHigh}
          y1={centerY - 6}
          x2={xHigh}
          y2={centerY + 6}
          stroke={palette.stroke}
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Point estimate marker */}
        <circle
          cx={xPoint}
          cy={centerY}
          r={5.5}
          fill={palette.fill}
          stroke="#09090b"
          strokeWidth={2}
        />
      </svg>

      <div className="flex items-center justify-between text-xs type-number text-zinc-400 px-1">
        <span>-{maxAbs} pts</span>
        <span className="text-zinc-300">0</span>
        <span>+{maxAbs} pts</span>
      </div>
      <p className="sr-only">{summary}</p>
    </div>
  );
}

export interface KappaGaugeProps {
  kappa: number;
  band: KappaBand;
  className?: string;
  weakColor?: string;
}

/**
 * Horizontal segmented Cohen's kappa calibration gauge (0.0 to 1.0).
 */
export function KappaGauge({ kappa, band, className, weakColor = '#ec4899' }: KappaGaugeProps) {
  const clipId = useId();
  const safeKappa = safeFinite(kappa);
  const clampedForPin = Math.max(0, Math.min(1, safeKappa));
  const bandMeta = KAPPA_BAND_META[band];

  const viewWidth = 400;
  const viewHeight = 42;
  const padX = 16;
  const barWidth = viewWidth - padX * 2;
  const barY = 16;
  const barH = 10;
  const pinX = padX + clampedForPin * barWidth;

  const segments = [
    { start: 0, end: 0.4, color: weakColor, opacity: 0.65 },
    { start: 0.4, end: 0.6, color: '#f97316', opacity: 0.65 },
    { start: 0.6, end: 0.8, color: '#284370', opacity: 0.9 },
    { start: 0.8, end: 1.0, color: '#10b981', opacity: 0.85 },
  ];

  const summary = `Cohen's kappa ${safeKappa.toFixed(2)}: ${bandMeta.label}.`;

  return (
    <div className={cn('w-full space-y-2', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('type-label font-semibold', bandMeta.textClass)}>
          {bandMeta.label}
        </span>
        <span className="type-number text-sm font-semibold text-zinc-100">
          κ = {safeKappa.toFixed(2)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label={summary}
        className="w-full h-11 overflow-hidden"
      >
        <clipPath id={clipId}>
          <rect x={padX} y={barY} width={barWidth} height={barH} rx={5} />
        </clipPath>

        <g clipPath={`url(#${clipId})`}>
          {segments.map((seg) => (
            <rect
              key={seg.start}
              x={padX + seg.start * barWidth}
              y={barY}
              width={(seg.end - seg.start) * barWidth}
              height={barH}
              fill={seg.color}
              fillOpacity={seg.opacity}
            />
          ))}
        </g>

        {/* Threshold dividers */}
        {[0.4, 0.6, 0.8].map((tick) => {
          const x = padX + tick * barWidth;
          return (
            <line
              key={tick}
              x1={x}
              y1={barY}
              x2={x}
              y2={barY + barH}
              stroke="#09090b"
              strokeWidth={1.5}
            />
          );
        })}

        {/* Indicator pin */}
        <polygon
          points={`${pinX},${barY - 3} ${pinX - 5},${barY - 11} ${pinX + 5},${barY - 11}`}
          fill="#fafafa"
        />
        <line
          x1={pinX}
          y1={barY - 3}
          x2={pinX}
          y2={barY + barH + 3}
          stroke="#fafafa"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </svg>

      <div className="flex items-center justify-between text-xs type-number text-zinc-400">
        <span>0.0</span>
        <span>0.4</span>
        <span>0.6</span>
        <span>0.8</span>
        <span>1.0</span>
      </div>
      <p className="sr-only">{summary}</p>
    </div>
  );
}

export interface AttemptStackBarProps {
  passed: number;
  failed: number;
  errors: number;
  height?: number;
  className?: string;
}

/**
 * Proportional horizontal stacked attempt bar (emerald pass, rose fail, amber error).
 */
export function AttemptStackBar({
  passed,
  failed,
  errors,
  height = 10,
  className,
}: AttemptStackBarProps) {
  const safePass = Math.max(0, safeFinite(passed));
  const safeFail = Math.max(0, safeFinite(failed));
  const safeErr = Math.max(0, safeFinite(errors));
  const total = safePass + safeFail + safeErr;
  const barHeight = Math.max(4, safeFinite(height, 10));

  const ariaLabel =
    total === 0
      ? '0 attempts recorded'
      : `${safePass} passed, ${safeFail} failed, ${safeErr} errors out of ${total} attempts`;

  const passPct = total > 0 ? (safePass / total) * 100 : 0;
  const failPct = total > 0 ? (safeFail / total) * 100 : 0;
  const errPct = total > 0 ? (safeErr / total) * 100 : 0;

  return (
    <svg
      viewBox={`0 0 100 ${barHeight}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={ariaLabel}
      style={{ height: `${barHeight}px` }}
      className={cn('w-full rounded-full overflow-hidden bg-zinc-800/80 block', className)}
    >
      {total > 0 && (
        <>
          {passPct > 0 && (
            <rect x={0} y={0} width={passPct} height={barHeight} fill="#10b981" />
          )}
          {failPct > 0 && (
            <rect x={passPct} y={0} width={failPct} height={barHeight} fill="#f43f5e" />
          )}
          {errPct > 0 && (
            <rect
              x={passPct + failPct}
              y={0}
              width={errPct}
              height={barHeight}
              fill="#f97316"
            />
          )}
        </>
      )}
    </svg>
  );
}

export interface BisectStepRailProps {
  steps: BisectStep[];
  culpritVersionNumber?: number | null;
  className?: string;
}

/**
 * Connected vertical step timeline showing bisect comparisons and culprit highlight.
 */
export function BisectStepRail({
  steps,
  culpritVersionNumber,
  className,
}: BisectStepRailProps) {
  if (steps.length === 0) {
    return null;
  }

  return (
    <ol
      aria-label="Bisect comparison steps"
      className={cn('relative space-y-3 pl-6', className)}
    >
      <span
        aria-hidden="true"
        className="absolute left-2.5 top-3 bottom-3 w-px bg-white/10"
      />
      {steps.map((step, index) => {
        const isCulpritStep =
          culpritVersionNumber != null &&
          step.versionB.versionNumber === culpritVersionNumber &&
          step.result.verdict === 'WORSE';

        return (
          <li
            key={`${step.versionA.id}-${step.versionB.id}-${index}`}
            className={cn(
              'relative rounded-lg border px-4 py-3 transition-colors',
              isCulpritStep
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-white/10 bg-bg-panel'
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'absolute -left-[19px] top-4 size-2.5 rounded-full border-2 border-bg-page',
                isCulpritStep
                  ? 'bg-red-400 ring-2 ring-red-500/40'
                  : step.result.verdict === 'WORSE'
                    ? 'bg-red-500'
                    : step.result.verdict === 'BETTER'
                      ? 'bg-emerald-500'
                      : step.result.verdict === 'UNRELIABLE'
                        ? 'bg-orange-500'
                        : 'bg-zinc-400'
              )}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="type-label text-zinc-400 tabular-nums">
                  Step {index + 1}
                </span>
                <span className="type-number text-sm font-semibold text-zinc-100">
                  v{step.versionA.versionNumber} → v{step.versionB.versionNumber}
                </span>
                {isCulpritStep && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-red-500/35 bg-red-500/10 text-red-300 text-xs font-medium">
                    Bad edit v{culpritVersionNumber}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <span className="type-number text-xs text-zinc-300">
                  {formatPercent(step.result.passRateA)} → {formatPercent(step.result.passRateB)} (
                  {step.result.pairedCases >= 2 ? formatSignedPoints(step.result.gapPoints) + ' pts' : 'insufficient pairs'})
                </span>
                <VerdictBadge verdict={step.result.verdict} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
