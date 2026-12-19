import { getKappaBand, type KappaBand } from '@gfp/core';

export function formatTokensCount(value: number | null | undefined, partial = false): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown';
  return value.toLocaleString() + (partial ? ' (partial)' : '');
}

export function formatDurationMs(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown';
  if (value >= 1000) return `${(value / 1000).toFixed(2)}s`;
  return `${Math.round(value)}ms`;
}

export function formatPercent(ratio: number | null | undefined): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function formatSignedPoints(points: number): string {
  const rounded = Math.round(points * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

export const KAPPA_BAND_META: Record<
  KappaBand,
  { label: string; rangeLabel: string; textClass: string; badgeClass: string }
> = {
  very_good: {
    label: 'Very good agreement',
    rangeLabel: 'Very good (> 0.80)',
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  },
  good: {
    label: 'Good agreement',
    rangeLabel: 'Good (0.60–0.80)',
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  },
  fair: {
    label: 'Fair agreement',
    rangeLabel: 'Fair (0.40–0.60)',
    textClass: 'text-orange-300',
    badgeClass: 'bg-orange-500/10 border-orange-500/20 text-orange-300',
  },
  weak: {
    label: 'Weak agreement',
    rangeLabel: 'Weak (< 0.40)',
    textClass: 'text-red-300',
    badgeClass: 'bg-red-500/10 border-red-500/25 text-red-300',
  },
};

export function getKappaDisplayMeta(kappa: number) {
  const band = getKappaBand(kappa);
  return { band, ...KAPPA_BAND_META[band] };
}
