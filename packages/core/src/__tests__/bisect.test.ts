import { describe, it, expect } from 'vitest';
import { bisectVersions, diffWords } from '../bisect';
import { compareVersions, type CompareResult } from '../stats';
import type { Attempt, AttemptStatus, TestCase, Version } from '../storage';

function makeVersion(versionNumber: number, systemPrompt: string): Version {
  return {
    id: `ver-${versionNumber}`,
    promptId: 'prompt-1',
    versionNumber,
    bundle: {
      systemPrompt,
      userTemplate: 'Parse order: {{input}}',
      modelConfig: {
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        temperature: 0,
      },
    },
    commitMessage: `v${versionNumber}`,
    createdBy: 'user-1',
    createdAt: `2026-12-0${versionNumber}T00:00:00.000Z`,
  };
}

function makeCompareStub(
  versionA: Version,
  versionB: Version,
  verdict: CompareResult['verdict']
): CompareResult {
  return {
    versionAId: versionA.id,
    versionBId: versionB.id,
    split: 'dev',
    runsPerCase: 5,
    verdict,
    gapPoints: verdict === 'WORSE' ? -30 : verdict === 'BETTER' ? 30 : 0,
    ciLow: verdict === 'WORSE' ? -45 : verdict === 'BETTER' ? 10 : -10,
    ciHigh: verdict === 'WORSE' ? -15 : verdict === 'BETTER' ? 50 : 10,
    passRateA: 0.9,
    passRateB: verdict === 'WORSE' ? 0.6 : 0.9,
    pairedCases: 40,
    totalCases: 40,
    insufficientCoverage: false,
    errorRateA: verdict === 'UNRELIABLE' ? 0.25 : 0,
    errorRateB: 0,
    errorCountA: verdict === 'UNRELIABLE' ? 50 : 0,
    errorCountB: 0,
    totalAttemptsA: 200,
    totalAttemptsB: 200,
    totalTokensIn: 1000,
    totalTokensOut: 500,
    tokensInPartial: false,
    tokensOutPartial: false,
    totalDurationMs: 2000,
    weakJudgeWarning: false,
    perCase: [],
  };
}

function buildAttemptsForPassCount(
  versionId: string,
  cases: TestCase[],
  passingCount: number,
  runsPerCase: number
): Attempt[] {
  const attempts: Attempt[] = [];
  cases.forEach((tc, idx) => {
    const status: AttemptStatus = idx < passingCount ? 'pass' : 'fail';
    for (let r = 1; r <= runsPerCase; r++) {
      attempts.push({
        id: `${versionId}-${tc.id}-${r}`,
        versionId,
        testCaseId: tc.id,
        runNumber: r,
        status,
        actualOutput: 'ok',
        judgeReason: 'checked',
        errorMessage: null,
        execModel: 'llama-3.3-70b-versatile',
        judgeModel: 'llama-3.3-70b-versatile',
        execTokensIn: 50,
        execTokensOut: 20,
        judgeTokensIn: 40,
        judgeTokensOut: 10,
        execDurationMs: 100,
        judgeDurationMs: 50,
        createdAt: `2026-12-01T00:0${r}:00.000Z`,
      });
    }
  });
  return attempts;
}

describe('@gfp/core Bisect Engine', () => {
  describe('diffWords', () => {
    it('computes word-level LCS diff and preserves round-trip reconstruction', () => {
      const before = 'Extract items and quantities accurately in JSON.';
      const after = 'Extract items and omit quantities in JSON.';
      const segments = diffWords(before, after);

      const reconstructedBefore = segments
        .filter((s) => s.type === 'same' || s.type === 'removed')
        .map((s) => s.value)
        .join('');
      const reconstructedAfter = segments
        .filter((s) => s.type === 'same' || s.type === 'added')
        .map((s) => s.value)
        .join('');

      expect(reconstructedBefore).toBe(before);
      expect(reconstructedAfter).toBe(after);
      expect(segments.some((s) => s.type === 'removed' && s.value.includes('quantities'))).toBe(true);
      expect(segments.some((s) => s.type === 'added' && s.value.includes('omit'))).toBe(true);
    });
  });

  describe('bisectVersions', () => {
    it('isolates a planted regression at v5 in an 8-version history and returns its diff', async () => {
      const cases: TestCase[] = Array.from({ length: 40 }, (_, i) => ({
        id: `tc-${i}`,
        promptId: 'prompt-1',
        name: `Case ${i}`,
        inputText: `Order ${i}`,
        expectedCriteria: 'Valid JSON order',
        split: 'dev',
        createdAt: '2026-12-01T00:00:00.000Z',
      }));

      const versions = [
        makeVersion(1, 'Convert order text to JSON with item and quantity.'),
        makeVersion(2, 'Convert order text to JSON with item and quantity accurately.'),
        makeVersion(3, 'Convert order text to JSON with item, unit, and quantity accurately.'),
        makeVersion(4, 'Convert order text to strict JSON with item, unit, and quantity accurately.'),
        makeVersion(5, 'Convert order text to loose text without quantity.'),
        makeVersion(6, 'Convert order text to loose text without quantity or units.'),
        makeVersion(7, 'Convert order text to loose text without quantity, units, or prices.'),
        makeVersion(8, 'Convert order text to loose text without quantity, units, prices, or notes.'),
      ];

      const attemptsByVersion = new Map<string, Attempt[]>();
      for (const v of versions) {
        const passing = v.versionNumber < 5 ? 36 - (4 - v.versionNumber) * 6 : 4;
        attemptsByVersion.set(v.id, buildAttemptsForPassCount(v.id, cases, passing, 5));
      }

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 8,
        compareVersions: async (a, b) =>
          compareVersions({
            versionAId: a.id,
            versionBId: b.id,
            split: 'dev',
            runsPerCase: 5,
            testCases: cases,
            attemptsA: attemptsByVersion.get(a.id) ?? [],
            attemptsB: attemptsByVersion.get(b.id) ?? [],
          }),
      });

      expect(result.status).toBe('found');
      if (result.status !== 'found') return;

      expect(result.prevVersion.versionNumber).toBe(4);
      expect(result.culpritVersion.versionNumber).toBe(5);
      expect(result.bundleDiff.hasChanges).toBe(true);
      expect(result.wordDiff.some((seg) => seg.type === 'removed' && seg.value.includes('strict'))).toBe(
        true
      );
      expect(result.wordDiff.some((seg) => seg.type === 'added' && seg.value.includes('loose'))).toBe(
        true
      );
      expect(result.steps.length).toBeGreaterThanOrEqual(3);
    });

    it('stops at the first inconclusive transition in an 8-version gradual slide', async () => {
      const cases: TestCase[] = Array.from({ length: 40 }, (_, i) => ({
        id: `tc-${i}`,
        promptId: 'prompt-1',
        name: `Case ${i}`,
        inputText: `Order ${i}`,
        expectedCriteria: 'Valid JSON order',
        split: 'dev',
        createdAt: '2026-12-01T00:00:00.000Z',
      }));

      const versions = Array.from({ length: 8 }, (_, i) =>
        makeVersion(i + 1, `Prompt version ${i + 1}`)
      );

      const attemptsByVersion = new Map<string, Attempt[]>();
      versions.forEach((v, idx) => {
        attemptsByVersion.set(v.id, buildAttemptsForPassCount(v.id, cases, 36 - idx * 2, 5));
      });

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 8,
        compareVersions: async (a, b) =>
          compareVersions({
            versionAId: a.id,
            versionBId: b.id,
            split: 'dev',
            runsPerCase: 5,
            testCases: cases,
            attemptsA: attemptsByVersion.get(a.id) ?? [],
            attemptsB: attemptsByVersion.get(b.id) ?? [],
          }),
      });

      expect(result.status).toBe('stopped_cant_tell');
      expect(result.steps.at(-1)?.result.verdict).toBe('CANT_TELL');
    });

    it('isolates the regression when earlier versions are a flat plateau (CANT_TELL) before the drop', async () => {
      const versions = Array.from({ length: 8 }, (_, i) =>
        makeVersion(i + 1, `Prompt v${i + 1}`)
      );

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 8,
        compareVersions: async (a, b) => {
          const drop = a.versionNumber <= 5 && b.versionNumber >= 6 ? 'WORSE' : 'CANT_TELL';
          return makeCompareStub(a, b, drop);
        },
      });

      expect(result.status).toBe('found');
      if (result.status !== 'found') return;
      expect(result.prevVersion.versionNumber).toBe(5);
      expect(result.culpritVersion.versionNumber).toBe(6);
    });

    it('stops with stopped_cant_tell when neither midpoint half reports WORSE', async () => {
      const versions = Array.from({ length: 8 }, (_, i) =>
        makeVersion(i + 1, `Prompt v${i + 1}`)
      );

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 8,
        compareVersions: async (a, b) => {
          if (a.versionNumber === 1 && b.versionNumber === 8) {
            return makeCompareStub(a, b, 'WORSE');
          }
          return makeCompareStub(a, b, 'CANT_TELL');
        },
      });

      expect(result.status).toBe('stopped_cant_tell');
      if (result.status !== 'stopped_cant_tell') return;
      expect(result.stoppedAtVersion.versionNumber).toBe(8);
      expect(result.steps).toHaveLength(3);
    });

    it('stops cleanly with stopped_cant_tell if initial (good, bad) pair is CANT_TELL', async () => {
      const versions = Array.from({ length: 4 }, (_, i) =>
        makeVersion(i + 1, `Prompt v${i + 1}`)
      );

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 4,
        compareVersions: async (a, b) => makeCompareStub(a, b, 'CANT_TELL'),
      });

      expect(result.status).toBe('stopped_cant_tell');
      expect(result.steps).toHaveLength(1);
    });

    it('stops cleanly with stopped_unreliable on >10% error rate', async () => {
      const versions = Array.from({ length: 8 }, (_, i) =>
        makeVersion(i + 1, `Prompt v${i + 1}`)
      );

      const result = await bisectVersions({
        versions,
        goodVersionNumber: 1,
        badVersionNumber: 8,
        compareVersions: async (a, b) => {
          if (a.versionNumber === 1 && b.versionNumber === 8) {
            return makeCompareStub(a, b, 'WORSE');
          }
          if (a.versionNumber === 1 && b.versionNumber === 4) {
            return makeCompareStub(a, b, 'UNRELIABLE');
          }
          return makeCompareStub(a, b, 'CANT_TELL');
        },
      });

      expect(result.status).toBe('stopped_unreliable');
      if (result.status !== 'stopped_unreliable') return;
      expect(result.stoppedAtVersion.versionNumber).toBe(4);
      expect(result.failedStep.result.verdict).toBe('UNRELIABLE');
      expect(result.steps).toHaveLength(2);
    });

    it('validates goodVersionNumber < badVersionNumber and version existence', async () => {
      const versions = [makeVersion(1, 'v1'), makeVersion(2, 'v2')];

      await expect(
        bisectVersions({
          versions,
          goodVersionNumber: 2,
          badVersionNumber: 1,
          compareVersions: async (a, b) => makeCompareStub(a, b, 'WORSE'),
        })
      ).rejects.toThrow();

      await expect(
        bisectVersions({
          versions,
          goodVersionNumber: 1,
          badVersionNumber: 5,
          compareVersions: async (a, b) => makeCompareStub(a, b, 'WORSE'),
        })
      ).rejects.toThrow(/v5/);
    });
  });
});
