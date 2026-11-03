/**
 * Bisect — binary-search regression isolation and word-level diffing for @gfp/core.
 *
 * Isolates the single edit between a known-good version and a bad version
 * using paired bootstrap compare verdicts, stopping honestly on CANT_TELL,
 * UNRELIABLE (>10% error), or gradual slides.
 */

import { diffVersions, type BundleDiff } from './diff.js';
import type { CompareResult } from './stats.js';
import type { Version } from './storage.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type WordDiffSegment = {
  type: 'same' | 'added' | 'removed';
  value: string;
};

export type FieldWordDiff = {
  field: string;
  segments: WordDiffSegment[];
};

export type BisectStep = {
  versionA: Version;
  versionB: Version;
  result: CompareResult;
};

export type BisectOptions = {
  versions: Version[];
  goodVersionNumber: number;
  badVersionNumber: number;
  compareVersions: (versionA: Version, versionB: Version) => Promise<CompareResult>;
};

export type BisectResult =
  | {
      status: 'found';
      prevVersion: Version;
      culpritVersion: Version;
      bundleDiff: BundleDiff;
      wordDiff: WordDiffSegment[];
      fieldWordDiffs: FieldWordDiff[];
      steps: BisectStep[];
      message: string;
    }
  | {
      status: 'no_single_bad_edit';
      message: string;
      steps: BisectStep[];
    }
  | {
      status: 'stopped_cant_tell';
      stoppedAtVersion: Version;
      message: string;
      steps: BisectStep[];
    }
  | {
      status: 'stopped_unreliable';
      stoppedAtVersion: Version;
      failedStep: BisectStep;
      message: string;
      steps: BisectStep[];
    };

// ─── Word-Level LCS Diff ─────────────────────────────────────────────────────

const MAX_LCS_CELLS = 250_000;

function pushSegment(segments: WordDiffSegment[], type: WordDiffSegment['type'], value: string): void {
  if (value.length === 0) return;
  const last = segments[segments.length - 1];
  if (last && last.type === type) {
    last.value += value;
  } else {
    segments.push({ type, value });
  }
}

/**
 * Compute word/whitespace-token diff between two strings using LCS.
 * Joining all `same` + `removed` segments reconstructs `before`, and
 * joining all `same` + `added` segments reconstructs `after`.
 */
export function diffWords(before: string, after: string): WordDiffSegment[] {
  if (before === after) {
    return before.length === 0 ? [] : [{ type: 'same', value: before }];
  }
  if (before.length === 0) {
    return [{ type: 'added', value: after }];
  }
  if (after.length === 0) {
    return [{ type: 'removed', value: before }];
  }

  const aTokens = before.match(/\S+|\s+/g) ?? [];
  const bTokens = after.match(/\S+|\s+/g) ?? [];

  let prefixLen = 0;
  const minLen = Math.min(aTokens.length, bTokens.length);
  while (prefixLen < minLen && aTokens[prefixLen] === bTokens[prefixLen]) {
    prefixLen += 1;
  }

  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    aTokens[aTokens.length - 1 - suffixLen] === bTokens[bTokens.length - 1 - suffixLen]
  ) {
    suffixLen += 1;
  }

  const aMid = aTokens.slice(prefixLen, aTokens.length - suffixLen);
  const bMid = bTokens.slice(prefixLen, bTokens.length - suffixLen);

  const segments: WordDiffSegment[] = [];
  if (prefixLen > 0) {
    pushSegment(segments, 'same', aTokens.slice(0, prefixLen).join(''));
  }

  const m = aMid.length;
  const n = bMid.length;

  if (m === 0 && n > 0) {
    pushSegment(segments, 'added', bMid.join(''));
  } else if (n === 0 && m > 0) {
    pushSegment(segments, 'removed', aMid.join(''));
  } else if (m > 0 && n > 0) {
    if (m * n > MAX_LCS_CELLS) {
      pushSegment(segments, 'removed', aMid.join(''));
      pushSegment(segments, 'added', bMid.join(''));
    } else {
      const cols = n + 1;
      const dp = new Uint32Array((m + 1) * cols);

      for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
          if (aMid[i] === bMid[j]) {
            dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
          } else {
            const down = dp[(i + 1) * cols + j];
            const right = dp[i * cols + (j + 1)];
            dp[i * cols + j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < m && j < n) {
        if (aMid[i] === bMid[j]) {
          pushSegment(segments, 'same', aMid[i]);
          i += 1;
          j += 1;
        } else if (dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)]) {
          pushSegment(segments, 'removed', aMid[i]);
          i += 1;
        } else {
          pushSegment(segments, 'added', bMid[j]);
          j += 1;
        }
      }
      while (i < m) {
        pushSegment(segments, 'removed', aMid[i]);
        i += 1;
      }
      while (j < n) {
        pushSegment(segments, 'added', bMid[j]);
        j += 1;
      }
    }
  }

  if (suffixLen > 0) {
    pushSegment(segments, 'same', aTokens.slice(aTokens.length - suffixLen).join(''));
  }

  return segments;
}

function buildCulpritDiffs(
  prevVersion: Version,
  culpritVersion: Version
): {
  bundleDiff: BundleDiff;
  wordDiff: WordDiffSegment[];
  fieldWordDiffs: FieldWordDiff[];
} {
  const bundleDiff = diffVersions(prevVersion, culpritVersion);
  const changedFields = bundleDiff.fields.filter((f) => f.type !== 'unchanged');
  const fieldWordDiffs: FieldWordDiff[] = changedFields.map((f) => ({
    field: f.field,
    segments: diffWords(f.before ?? '', f.after ?? ''),
  }));

  const primary =
    fieldWordDiffs.find((f) => f.field === 'content') ??
    fieldWordDiffs.find((f) => f.field === 'systemPrompt') ??
    fieldWordDiffs.find((f) => f.field === 'userTemplate') ??
    fieldWordDiffs[0];

  const wordDiff = primary
    ? primary.segments
    : diffWords(prevVersion.content, culpritVersion.content);

  return { bundleDiff, wordDiff, fieldWordDiffs };
}

// ─── Binary Search Bisect ────────────────────────────────────────────────────

/**
 * Binary-search version history between a known-good version and a bad
 * version to isolate the exact edit where quality regressed.
 */
export async function bisectVersions(options: BisectOptions): Promise<BisectResult> {
  const { versions, goodVersionNumber, badVersionNumber, compareVersions } = options;

  if (goodVersionNumber >= badVersionNumber) {
    throw new Error(
      `goodVersionNumber (v${goodVersionNumber}) must be less than badVersionNumber (v${badVersionNumber}).`
    );
  }

  const sorted = [...versions].sort((a, b) => a.versionNumber - b.versionNumber);
  const goodIdx = sorted.findIndex((v) => v.versionNumber === goodVersionNumber);
  const badIdx = sorted.findIndex((v) => v.versionNumber === badVersionNumber);

  if (goodIdx === -1) {
    throw new Error(`Good version v${goodVersionNumber} not found in version history.`);
  }
  if (badIdx === -1) {
    throw new Error(`Bad version v${badVersionNumber} not found in version history.`);
  }

  const range = sorted.slice(goodIdx, badIdx + 1);
  const steps: BisectStep[] = [];

  async function runCompare(versionA: Version, versionB: Version): Promise<BisectStep> {
    const existing = steps.find(
      (s) => s.versionA.id === versionA.id && s.versionB.id === versionB.id
    );
    if (existing) return existing;

    const result = await compareVersions(versionA, versionB);
    const step: BisectStep = { versionA, versionB, result };
    steps.push(step);
    return step;
  }

  let low = 0;
  let high = range.length - 1;

  // Verify initial (good, bad) pair before searching.
  const initialStep = await runCompare(range[low], range[high]);
  if (initialStep.result.verdict === 'UNRELIABLE') {
    return {
      status: 'stopped_unreliable',
      stoppedAtVersion: range[high],
      failedStep: initialStep,
      message: `Stopped: comparison v${range[low].versionNumber} -> v${range[high].versionNumber} was UNRELIABLE (>10% errors or no paired cases).`,
      steps,
    };
  }
  if (initialStep.result.verdict !== 'WORSE') {
    return {
      status: 'stopped_cant_tell',
      stoppedAtVersion: range[high],
      message: `Stopped: baseline comparison v${range[low].versionNumber} -> v${range[high].versionNumber} returned ${initialStep.result.verdict}.`,
      steps,
    };
  }

  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);

    const leftStep = await runCompare(range[low], range[mid]);
    if (leftStep.result.verdict === 'UNRELIABLE') {
      return {
        status: 'stopped_unreliable',
        stoppedAtVersion: range[mid],
        failedStep: leftStep,
        message: `Stopped at v${range[mid].versionNumber}: comparison v${range[low].versionNumber} -> v${range[mid].versionNumber} was UNRELIABLE.`,
        steps,
      };
    }

    if (leftStep.result.verdict === 'WORSE') {
      high = mid;
      continue;
    }

    if (leftStep.result.verdict === 'CANT_TELL') {
      return {
        status: 'stopped_cant_tell',
        stoppedAtVersion: range[mid],
        message: 'The first midpoint comparison returned CAN\'T TELL.',
        steps,
      };
    }

    // The left half improved, so check whether the right half regressed.
    const rightStep = await runCompare(range[mid], range[high]);
    if (rightStep.result.verdict === 'UNRELIABLE') {
      return {
        status: 'stopped_unreliable',
        stoppedAtVersion: range[high],
        failedStep: rightStep,
        message: `Stopped at v${range[mid].versionNumber}: comparison v${range[mid].versionNumber} -> v${range[high].versionNumber} was UNRELIABLE.`,
        steps,
      };
    }

    if (rightStep.result.verdict === 'WORSE') {
      low = mid;
      continue;
    }

    if (rightStep.result.verdict === 'CANT_TELL') {
      return {
        status: 'stopped_cant_tell',
        stoppedAtVersion: range[high],
        message: 'The second midpoint comparison returned CAN\'T TELL.',
        steps,
      };
    }

    // Both halves improved. If they are adjacent edits, neither supports a culprit.
    if (high - low === 2) {
      return {
        status: 'no_single_bad_edit',
        message: 'no single bad edit found',
        steps,
      };
    }

    return {
      status: 'stopped_cant_tell',
      stoppedAtVersion: range[mid],
      message: `Stopped at v${range[mid].versionNumber}: both v${range[low].versionNumber} -> v${range[mid].versionNumber} (${leftStep.result.verdict}) and v${range[mid].versionNumber} -> v${range[high].versionNumber} (${rightStep.result.verdict}) conflict with the measured regression across the full range.`,
      steps,
    };
  }

  const finalStep = await runCompare(range[low], range[high]);
  if (finalStep.result.verdict === 'UNRELIABLE') {
    return {
      status: 'stopped_unreliable',
      stoppedAtVersion: range[high],
      failedStep: finalStep,
      message: `Stopped at v${range[high].versionNumber}: final comparison was UNRELIABLE.`,
      steps,
    };
  }

  if (finalStep.result.verdict === 'WORSE') {
    const prevVersion = range[low];
    const culpritVersion = range[high];
    const { bundleDiff, wordDiff, fieldWordDiffs } = buildCulpritDiffs(
      prevVersion,
      culpritVersion
    );

    return {
      status: 'found',
      prevVersion,
      culpritVersion,
      bundleDiff,
      wordDiff,
      fieldWordDiffs,
      steps,
      message: `Regression isolated to v${culpritVersion.versionNumber} (vs v${prevVersion.versionNumber}).`,
    };
  }

  return {
    status: 'no_single_bad_edit',
    message: 'no single bad edit found',
    steps,
  };
}
