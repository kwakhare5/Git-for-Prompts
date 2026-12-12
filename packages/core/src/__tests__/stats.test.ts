import { describe, it, expect } from 'vitest';
import {
  selectLatestAttempts,
  compareVersions,
  splitTestCases,
  computeJudgeAgreement,
  computeFlipRate,
  getKappaBand,
} from '../stats';
import type { Attempt, AttemptStatus, TestCase, TestSplit } from '../storage';

function makeTestCase(id: string, split: TestSplit = 'dev'): TestCase {
  return {
    id,
    promptId: 'prompt-1',
    name: `Case ${id}`,
    inputText: `Input for ${id}`,
    expectedCriteria: 'Should be valid',
    split,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeAttempt(
  overrides: Partial<Attempt> & Pick<Attempt, 'id' | 'versionId' | 'testCaseId' | 'status'>
): Attempt {
  return {
    runNumber: 1,
    actualOutput: overrides.status === 'error' ? null : 'ok',
    judgeReason: overrides.status === 'error' ? null : 'checked',
    errorMessage: overrides.status === 'error' ? 'judge error' : null,
    execModel: 'llama-3.3-70b-versatile',
    judgeModel: 'llama-3.3-70b-versatile',
    execTokensIn: 100,
    execTokensOut: 50,
    judgeTokensIn: 80,
    judgeTokensOut: 20,
    execDurationMs: 300,
    judgeDurationMs: 150,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function buildUniformAttempts(
  versionId: string,
  cases: TestCase[],
  runsPerCase: number,
  perCaseStatuses: AttemptStatus[][]
): Attempt[] {
  const attempts: Attempt[] = [];
  cases.forEach((tc, caseIdx) => {
    const statuses = perCaseStatuses[caseIdx];
    for (let run = 0; run < runsPerCase; run++) {
      attempts.push(
        makeAttempt({
          id: `${versionId}-${tc.id}-r${run + 1}`,
          versionId,
          testCaseId: tc.id,
          runNumber: run + 1,
          status: statuses[run % statuses.length],
          createdAt: `2026-12-01T00:0${run}:00.000Z`,
        })
      );
    }
  });
  return attempts;
}

describe('@gfp/core Stats Engine', () => {
  describe('selectLatestAttempts', () => {
    it('keeps latest runsPerCase attempts per test case sorted by createdAt desc, runNumber desc', () => {
      const attempts: Attempt[] = [
        makeAttempt({
          id: 'old-1',
          versionId: 'v1',
          testCaseId: 'c1',
          runNumber: 1,
          status: 'fail',
          createdAt: '2026-12-01T10:00:00.000Z',
        }),
        makeAttempt({
          id: 'new-tie-1',
          versionId: 'v1',
          testCaseId: 'c1',
          runNumber: 1,
          status: 'pass',
          createdAt: '2026-12-02T10:00:00.000Z',
        }),
        makeAttempt({
          id: 'new-tie-2',
          versionId: 'v1',
          testCaseId: 'c1',
          runNumber: 2,
          status: 'pass',
          createdAt: '2026-12-02T10:00:00.000Z',
        }),
        makeAttempt({
          id: 'c2-1',
          versionId: 'v1',
          testCaseId: 'c2',
          runNumber: 1,
          status: 'pass',
          createdAt: '2026-12-01T10:00:00.000Z',
        }),
      ];

      const selected = selectLatestAttempts(attempts, 2);
      const c1Selected = selected.filter((a) => a.testCaseId === 'c1');
      const c2Selected = selected.filter((a) => a.testCaseId === 'c2');

      expect(c1Selected.map((a) => a.id)).toEqual(['new-tie-2', 'new-tie-1']);
      expect(c2Selected.map((a) => a.id)).toEqual(['c2-1']);
      expect(selectLatestAttempts(attempts, 0)).toEqual([]);
    });
  });

  describe('compareVersions', () => {
    it('returns CANT_TELL with 0..0 CI for self-comparison / identical ties', () => {
      const cases = Array.from({ length: 10 }, (_, i) => makeTestCase(`c${i}`));
      const statuses: AttemptStatus[][] = cases.map((_, i) =>
        i < 7 ? ['pass', 'pass', 'pass', 'pass', 'pass'] : ['fail', 'fail', 'fail', 'fail', 'fail']
      );
      const attempts = buildUniformAttempts('v1', cases, 5, statuses);

      const result = compareVersions({
        versionAId: 'v1',
        versionBId: 'v1',
        split: 'dev',
        runsPerCase: 5,
        testCases: cases,
        attemptsA: attempts,
        attemptsB: attempts,
      });

      expect(result.verdict).toBe('CANT_TELL');
      expect(result.gapPoints).toBe(0);
      expect(result.ciLow).toBe(0);
      expect(result.ciHigh).toBe(0);
      expect(result.pairedCases).toBe(10);
      expect(result.totalTokensIn).toBe(9000);
    });

    it.each([
      [20, 1, 'CANT_TELL'],
      [10, 9, 'CANT_TELL'],
      [10, 10, 'WORSE'],
      [20, 17, 'CANT_TELL'],
      [20, 18, 'WORSE'],
    ] as const)('checks decisive coverage (%i selected, %i paired)', (selected, paired, verdict) => {
      const cases = Array.from({ length: selected }, (_, i) => makeTestCase(`case-${i}`));
      const availableCases = cases.slice(0, paired);
      const result = compareVersions({
        versionAId: 'a',
        versionBId: 'b',
        split: 'dev',
        runsPerCase: 1,
        testCases: cases,
        attemptsA: buildUniformAttempts('a', availableCases, 1, availableCases.map(() => ['pass'])),
        attemptsB: buildUniformAttempts('b', availableCases, 1, availableCases.map(() => ['fail'])),
      });

      expect(result.verdict).toBe(verdict);
      expect(result.pairedCases).toBe(paired);
    });

    it('returns WORSE on clear regression (90% vs 40%) and BETTER on clear improvement', () => {
      const cases = Array.from({ length: 20 }, (_, i) => makeTestCase(`c${i}`));
      const statuses90: AttemptStatus[][] = cases.map((_, i) =>
        i < 18 ? ['pass', 'pass', 'pass', 'pass', 'pass'] : ['fail', 'fail', 'fail', 'fail', 'fail']
      );
      const statuses40: AttemptStatus[][] = cases.map((_, i) =>
        i < 8 ? ['pass', 'pass', 'pass', 'pass', 'pass'] : ['fail', 'fail', 'fail', 'fail', 'fail']
      );

      const attempts90 = buildUniformAttempts('v1', cases, 5, statuses90);
      const attempts40 = buildUniformAttempts('v2', cases, 5, statuses40);

      const regressed = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 5,
        testCases: cases,
        attemptsA: attempts90,
        attemptsB: attempts40,
      });

      expect(regressed.verdict).toBe('WORSE');
      expect(regressed.gapPoints).toBeCloseTo(-50, 5);
      expect(regressed.ciHigh).toBeLessThan(0);

      const improved = compareVersions({
        versionAId: 'v2',
        versionBId: 'v1',
        split: 'dev',
        runsPerCase: 5,
        testCases: cases,
        attemptsA: attempts40,
        attemptsB: attempts90,
      });

      expect(improved.verdict).toBe('BETTER');
      expect(improved.gapPoints).toBeCloseTo(50, 5);
      expect(improved.ciLow).toBeGreaterThan(0);
    });

    it('demonstrates higher statistical power on 40 cases than 5 cases for the same +20pp gain', () => {
      // 5 cases: 3 pass -> 4 pass (+20pp). 40 cases: 24 pass -> 32 pass (+20pp).
      const smallCases = Array.from({ length: 5 }, (_, i) => makeTestCase(`s${i}`));
      const smallA = buildUniformAttempts(
        'v1',
        smallCases,
        5,
        smallCases.map((_, i) => (i < 3 ? ['pass'] : ['fail']))
      );
      const smallB = buildUniformAttempts(
        'v2',
        smallCases,
        5,
        smallCases.map((_, i) => (i < 4 ? ['pass'] : ['fail']))
      );

      const smallResult = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 5,
        testCases: smallCases,
        attemptsA: smallA,
        attemptsB: smallB,
      });

      const largeCases = Array.from({ length: 40 }, (_, i) => makeTestCase(`l${i}`));
      const largeA = buildUniformAttempts(
        'v1',
        largeCases,
        5,
        largeCases.map((_, i) => (i < 24 ? ['pass'] : ['fail']))
      );
      const largeB = buildUniformAttempts(
        'v2',
        largeCases,
        5,
        largeCases.map((_, i) => (i < 32 ? ['pass'] : ['fail']))
      );

      const largeResult = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 5,
        testCases: largeCases,
        attemptsA: largeA,
        attemptsB: largeB,
      });

      expect(smallResult.gapPoints).toBeCloseTo(20, 5);
      expect(largeResult.gapPoints).toBeCloseTo(20, 5);
      expect(smallResult.verdict).toBe('CANT_TELL');
      expect(largeResult.verdict).toBe('BETTER');
    });

    it('excludes error attempts from pass rates and flags >10% errors as UNRELIABLE', () => {
      const cases = Array.from({ length: 10 }, (_, i) => makeTestCase(`c${i}`));
      // 4 runs per case = 40 attempts. 4 errors = 10% (allowed); 5 errors = 12.5% (UNRELIABLE).
      const attemptsA = buildUniformAttempts(
        'v1',
        cases,
        4,
        cases.map(() => ['fail', 'fail', 'fail', 'fail'])
      );
      const attemptsB10PctErr = buildUniformAttempts(
        'v2',
        cases,
        4,
        cases.map((_, i) => (i < 4 ? ['pass', 'pass', 'pass', 'error'] : ['pass', 'pass', 'pass', 'pass']))
      );

      const atLimit = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 4,
        testCases: cases,
        attemptsA,
        attemptsB: attemptsB10PctErr,
      });

      expect(atLimit.errorRateB).toBeCloseTo(0.1, 6);
      expect(atLimit.passRateB).toBe(1);
      expect(atLimit.verdict).toBe('BETTER');

      // Add a 5th error (12.5% > 10%)
      const attemptsB125PctErr = attemptsB10PctErr.map((a, idx) =>
        idx === 16 ? { ...a, status: 'error' as const } : a
      );

      const overLimit = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 4,
        testCases: cases,
        attemptsA,
        attemptsB: attemptsB125PctErr,
      });

      expect(overLimit.errorRateB).toBeCloseTo(0.125, 6);
      expect(overLimit.verdict).toBe('UNRELIABLE');
    });

    it('returns UNRELIABLE when a version has 0 attempts or 0 paired cases', () => {
      const cases = [makeTestCase('c1'), makeTestCase('c2')];
      const attemptsA = buildUniformAttempts('v1', cases, 2, [['pass', 'pass'], ['pass', 'pass']]);

      const missingB = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 2,
        testCases: cases,
        attemptsA,
        attemptsB: [],
      });

      expect(missingB.errorRateB).toBe(1);
      expect(missingB.pairedCases).toBe(0);
      expect(missingB.verdict).toBe('UNRELIABLE');
    });

    it('flags weakJudgeWarning when weakJudgeKappa < 0.4 and sums tokens/duration with null fallback', () => {
      const cases = [makeTestCase('c1', 'dev'), makeTestCase('c2', 'held_out')];
      const attemptsA = [
        makeAttempt({
          id: 'a1',
          versionId: 'v1',
          testCaseId: 'c1',
          status: 'pass',
          execTokensIn: 10,
          judgeTokensIn: 5,
          execTokensOut: null,
          judgeTokensOut: null,
          execDurationMs: 100,
          judgeDurationMs: null,
        }),
        makeAttempt({
          id: 'a2-held-out',
          versionId: 'v1',
          testCaseId: 'c2',
          status: 'fail',
          execTokensIn: 999,
        }),
      ];
      const attemptsB = [
        makeAttempt({
          id: 'b1',
          versionId: 'v2',
          testCaseId: 'c1',
          status: 'pass',
          execTokensIn: null,
          judgeTokensIn: 20,
          execTokensOut: null,
          judgeTokensOut: null,
          execDurationMs: 250,
          judgeDurationMs: 50,
        }),
      ];

      const weakResult = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 1,
        testCases: cases,
        attemptsA,
        attemptsB,
        weakJudgeKappa: 0.39,
      });

      expect(weakResult.weakJudgeWarning).toBe(true);
      expect(weakResult.totalCases).toBe(1);
      expect(weakResult.totalTokensIn).toBe(35);
      expect(weakResult.totalTokensOut).toBeNull();
      expect(weakResult.totalDurationMs).toBe(400);

      const strongResult = compareVersions({
        versionAId: 'v1',
        versionBId: 'v2',
        split: 'dev',
        runsPerCase: 1,
        testCases: cases,
        attemptsA,
        attemptsB,
        weakJudgeKappa: 0.4,
      });

      expect(strongResult.weakJudgeWarning).toBe(false);
    });
  });

  describe('splitTestCases', () => {
    it('splits deterministically 50/50 into dev and held_out and guards against re-splitting without force', () => {
      const cases = Array.from({ length: 41 }, (_, i) => makeTestCase(`tc-${i}`, 'dev'));
      const first = splitTestCases(cases, { seed: 123 });
      const second = splitTestCases(cases, { seed: 123 });

      expect(first.devCount).toBe(21);
      expect(first.heldOutCount).toBe(20);
      expect(first.updates).toEqual(second.updates);

      const alreadySplit = first.updates.map((u) => ({ id: u.id, split: u.split }));
      expect(() => splitTestCases(alreadySplit)).toThrow(/held_out/);

      const forced = splitTestCases(alreadySplit, { seed: 999, force: true });
      expect(forced.devCount).toBe(21);
      expect(forced.heldOutCount).toBe(20);
    });
  });

  describe('computeJudgeAgreement & computeFlipRate', () => {
    it('matches hand-verified Cohen Kappa calculation and excludes judge errors', () => {
      // Hand-verified 2x2 matrix (n = 20):
      // tp = 10, tn = 6, fn = 2 (human=pass, judge=fail), fp = 2 (human=fail, judge=pass)
      // p_o = 16 / 20 = 0.8
      // p_human_pass = 12 / 20 = 0.6, p_judge_pass = 12 / 20 = 0.6
      // p_e = 0.6*0.6 + 0.4*0.4 = 0.52
      // kappa = (0.8 - 0.52) / (1 - 0.52) = 0.28 / 0.48 = 7/12
      const pairs = [
        ...Array.from({ length: 10 }, () => ({ human: 'pass' as const, judge: 'pass' as const })),
        ...Array.from({ length: 6 }, () => ({ human: 'fail' as const, judge: 'fail' as const })),
        ...Array.from({ length: 2 }, () => ({ human: 'pass' as const, judge: 'fail' as const })),
        ...Array.from({ length: 2 }, () => ({ human: 'fail' as const, judge: 'pass' as const })),
        { human: 'pass' as const, judge: 'error' as const },
        { human: 'fail' as const, judge: 'error' as const },
      ];

      const agreement = computeJudgeAgreement(pairs);
      expect(agreement.sampleSize).toBe(20);
      expect(agreement.errorCount).toBe(2);
      expect(agreement.rawAgreement).toBeCloseTo(0.8, 6);
      expect(agreement.cohensKappa).toBeCloseTo(7 / 12, 6);
      expect(agreement.kappaBand).toBe('fair');
    });

    it('handles zero-denominator perfect agreement and maps all kappa bands', () => {
      const perfect = computeJudgeAgreement([
        { human: 'pass', judge: 'pass' },
        { human: 'pass', judge: 'pass' },
      ]);
      expect(perfect.cohensKappa).toBe(1);
      expect(perfect.kappaBand).toBe('very_good');

      expect(getKappaBand(0.39)).toBe('weak');
      expect(getKappaBand(0.4)).toBe('fair');
      expect(getKappaBand(0.6)).toBe('good');
      expect(getKappaBand(0.8)).toBe('good');
      expect(getKappaBand(0.81)).toBe('very_good');
    });

    it('computes flip rate excluding pairs with errors', () => {
      const result = computeFlipRate([
        { baseline: 'pass', comparison: 'pass' },
        { baseline: 'pass', comparison: 'fail' },
        { baseline: 'fail', comparison: 'fail' },
        { baseline: 'fail', comparison: 'pass' },
        { baseline: 'error', comparison: 'pass' },
        { baseline: 'pass', comparison: 'error' },
      ]);

      expect(result.validPairs).toBe(4);
      expect(result.errorCount).toBe(2);
      expect(result.flips).toBe(2);
      expect(result.flipRate).toBeCloseTo(0.5, 6);

      const empty = computeFlipRate([{ baseline: 'error', comparison: 'pass' }]);
      expect(empty.validPairs).toBe(0);
      expect(empty.flipRate).toBe(0);
    });
  });
});
