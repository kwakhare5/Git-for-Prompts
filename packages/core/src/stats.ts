/**
 * Stats — statistical comparison, attempt selection, split, and judge calibration
 * metrics for @gfp/core.
 *
 * Pure TypeScript with zero framework or database dependencies.
 */

import type {
  Attempt,
  AttemptStatus,
  CompareVerdict,
  HumanLabelValue,
  TestCase,
  TestSplit,
} from './storage.js';

// ─── Types ───────────────────────────────────────────────────────────────────

export type KappaBand = 'weak' | 'fair' | 'good' | 'very_good';

export type CaseComparison = {
  testCaseId: string;
  passRateA: number | null;
  passRateB: number | null;
  passCountA: number;
  failCountA: number;
  errorCountA: number;
  passCountB: number;
  failCountB: number;
  errorCountB: number;
  paired: boolean;
};

export type CompareVersionsParams = {
  versionAId: string;
  versionBId: string;
  split: TestSplit;
  runsPerCase: number;
  testCases: TestCase[];
  attemptsA: Attempt[];
  attemptsB: Attempt[];
  resamples?: number;
  seed?: number;
  weakJudgeKappa?: number | null;
};

export type CompareResult = {
  versionAId: string;
  versionBId: string;
  split: TestSplit;
  runsPerCase: number;
  verdict: CompareVerdict;
  gapPoints: number;
  ciLow: number;
  ciHigh: number;
  passRateA: number;
  passRateB: number;
  pairedCases: number;
  totalCases: number;
  errorRateA: number;
  errorRateB: number;
  errorCountA: number;
  errorCountB: number;
  totalAttemptsA: number;
  totalAttemptsB: number;
  totalTokensIn: number | null;
  totalTokensOut: number | null;
  totalDurationMs: number | null;
  weakJudgeWarning: boolean;
  perCase: CaseComparison[];
};

export type SplitTestCasesOptions = {
  seed?: number;
  force?: boolean;
};

export type SplitTestCasesResult = {
  updates: { id: string; split: TestSplit }[];
  devCount: number;
  heldOutCount: number;
};

export type JudgeAgreementPair = {
  human: HumanLabelValue;
  judge: AttemptStatus;
};

export type JudgeAgreementResult = {
  sampleSize: number;
  errorCount: number;
  rawAgreement: number;
  cohensKappa: number;
  kappaBand: KappaBand;
};

export type FlipRatePair = {
  baseline: AttemptStatus;
  comparison: AttemptStatus;
};

export type FlipRateResult = {
  flipRate: number;
  flips: number;
  validPairs: number;
  errorCount: number;
};

// ─── Constants & Helpers ─────────────────────────────────────────────────────

const DEFAULT_BOOTSTRAP_RESAMPLES = 2000;
const DEFAULT_BOOTSTRAP_SEED = 42;

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Deterministic Mulberry32 PRNG returning floats in [0, 1).
 * Ensures CLI and Web produce identical bootstrap confidence intervals.
 */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function compareAttemptsNewestFirst(a: Attempt, b: Attempt): number {
  const timeA = Date.parse(a.createdAt);
  const timeB = Date.parse(b.createdAt);
  if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) {
    if (timeB !== timeA) return timeB - timeA;
  } else if (b.createdAt !== a.createdAt) {
    return b.createdAt.localeCompare(a.createdAt);
  }
  return b.runNumber - a.runNumber;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function sumNullable(values: (number | null | undefined)[]): number | null {
  let sum = 0;
  let hasValue = false;
  for (const value of values) {
    if (value !== null && value !== undefined) {
      sum += value;
      hasValue = true;
    }
  }
  return hasValue ? sum : null;
}

function summarizeCaseAttempts(attempts: Attempt[]): {
  passCount: number;
  failCount: number;
  errorCount: number;
  passRate: number | null;
} {
  let passCount = 0;
  let failCount = 0;
  let errorCount = 0;

  for (const attempt of attempts) {
    if (attempt.status === 'pass') passCount += 1;
    else if (attempt.status === 'fail') failCount += 1;
    else errorCount += 1;
  }

  const validCount = passCount + failCount;
  return {
    passCount,
    failCount,
    errorCount,
    passRate: validCount > 0 ? passCount / validCount : null,
  };
}

// ─── Attempt Selection ───────────────────────────────────────────────────────

/**
 * Group attempts by `testCaseId` and keep up to the latest `runsPerCase`
 * attempts per test case (ordered by `createdAt` desc, then `runNumber` desc).
 */
export function groupLatestAttemptsByCase(
  attempts: Attempt[],
  runsPerCase: number
): Map<string, Attempt[]> {
  const grouped = new Map<string, Attempt[]>();
  if (runsPerCase <= 0) return grouped;

  for (const attempt of attempts) {
    const existing = grouped.get(attempt.testCaseId);
    if (existing) {
      existing.push(attempt);
    } else {
      grouped.set(attempt.testCaseId, [attempt]);
    }
  }

  for (const [testCaseId, caseAttempts] of grouped.entries()) {
    caseAttempts.sort(compareAttemptsNewestFirst);
    if (caseAttempts.length > runsPerCase) {
      grouped.set(testCaseId, caseAttempts.slice(0, runsPerCase));
    }
  }

  return grouped;
}

/**
 * Select up to the latest `runsPerCase` attempts per test case from an
 * append-only attempt list (sorted by `createdAt` desc, `runNumber` desc).
 */
export function selectLatestAttempts(attempts: Attempt[], runsPerCase: number): Attempt[] {
  const grouped = groupLatestAttemptsByCase(attempts, runsPerCase);
  const selected: Attempt[] = [];
  for (const caseAttempts of grouped.values()) {
    selected.push(...caseAttempts);
  }
  return selected;
}

// ─── Paired Case-Level Bootstrap Comparison ──────────────────────────────────

/**
 * Compare two versions on a split using paired case-level bootstrap
 * resampling (2,000 resamples by default, 95% two-sided CI, 10% error cutoff).
 */
export function compareVersions(params: CompareVersionsParams): CompareResult {
  const {
    versionAId,
    versionBId,
    split,
    runsPerCase,
    testCases,
    attemptsA,
    attemptsB,
    resamples = DEFAULT_BOOTSTRAP_RESAMPLES,
    seed = DEFAULT_BOOTSTRAP_SEED,
    weakJudgeKappa,
  } = params;

  if (resamples <= 0) {
    throw new Error('resamples must be a positive integer');
  }

  const splitCases = testCases.filter((tc) => tc.split === split);
  const splitCaseIds = new Set(splitCases.map((tc) => tc.id));

  const groupedA = groupLatestAttemptsByCase(
    attemptsA.filter((a) => splitCaseIds.has(a.testCaseId)),
    runsPerCase
  );
  const groupedB = groupLatestAttemptsByCase(
    attemptsB.filter((a) => splitCaseIds.has(a.testCaseId)),
    runsPerCase
  );

  const usedAttemptsA: Attempt[] = [];
  const usedAttemptsB: Attempt[] = [];
  for (const tc of splitCases) {
    const aList = groupedA.get(tc.id);
    if (aList) usedAttemptsA.push(...aList);
    const bList = groupedB.get(tc.id);
    if (bList) usedAttemptsB.push(...bList);
  }

  const totalAttemptsA = usedAttemptsA.length;
  const totalAttemptsB = usedAttemptsB.length;
  const errorCountA = usedAttemptsA.filter((a) => a.status === 'error').length;
  const errorCountB = usedAttemptsB.filter((a) => a.status === 'error').length;

  const errorRateA =
    totalAttemptsA === 0 ? (splitCases.length > 0 ? 1 : 0) : errorCountA / totalAttemptsA;
  const errorRateB =
    totalAttemptsB === 0 ? (splitCases.length > 0 ? 1 : 0) : errorCountB / totalAttemptsB;

  const perCase: CaseComparison[] = [];
  const pairedRates: { rateA: number; rateB: number }[] = [];

  for (const tc of splitCases) {
    const summaryA = summarizeCaseAttempts(groupedA.get(tc.id) ?? []);
    const summaryB = summarizeCaseAttempts(groupedB.get(tc.id) ?? []);
    const paired = summaryA.passRate !== null && summaryB.passRate !== null;

    perCase.push({
      testCaseId: tc.id,
      passRateA: summaryA.passRate,
      passRateB: summaryB.passRate,
      passCountA: summaryA.passCount,
      failCountA: summaryA.failCount,
      errorCountA: summaryA.errorCount,
      passCountB: summaryB.passCount,
      failCountB: summaryB.failCount,
      errorCountB: summaryB.errorCount,
      paired,
    });

    if (summaryA.passRate !== null && summaryB.passRate !== null) {
      pairedRates.push({ rateA: summaryA.passRate, rateB: summaryB.passRate });
    }
  }

  const pairedCases = pairedRates.length;
  let passRateA = 0;
  let passRateB = 0;
  let gapPoints = 0;
  let ciLow = 0;
  let ciHigh = 0;

  if (pairedCases > 0) {
    let sumA = 0;
    let sumB = 0;
    for (const pair of pairedRates) {
      sumA += pair.rateA;
      sumB += pair.rateB;
    }
    passRateA = sumA / pairedCases;
    passRateB = sumB / pairedCases;
    gapPoints = normalizeZero((passRateB - passRateA) * 100);

    const rng = createPrng(seed);
    const bootstrapGaps = new Array<number>(resamples);

    for (let r = 0; r < resamples; r++) {
      let sumDiff = 0;
      for (let k = 0; k < pairedCases; k++) {
        const idx = Math.floor(rng() * pairedCases);
        const pair = pairedRates[idx];
        sumDiff += pair.rateB - pair.rateA;
      }
      bootstrapGaps[r] = normalizeZero((sumDiff / pairedCases) * 100);
    }

    bootstrapGaps.sort((a, b) => a - b);
    ciLow = normalizeZero(percentile(bootstrapGaps, 0.025));
    ciHigh = normalizeZero(percentile(bootstrapGaps, 0.975));
  }

  const tooManyErrorsA =
    totalAttemptsA === 0 ? splitCases.length > 0 : errorCountA * 10 > totalAttemptsA;
  const tooManyErrorsB =
    totalAttemptsB === 0 ? splitCases.length > 0 : errorCountB * 10 > totalAttemptsB;

  let verdict: CompareVerdict;
  if (tooManyErrorsA || tooManyErrorsB || pairedCases === 0) {
    verdict = 'UNRELIABLE';
  } else if (ciLow > 0) {
    verdict = 'BETTER';
  } else if (ciHigh < 0) {
    verdict = 'WORSE';
  } else {
    verdict = 'CANT_TELL';
  }

  const allUsedAttempts = [...usedAttemptsA, ...usedAttemptsB];
  const totalTokensIn = sumNullable(
    allUsedAttempts.flatMap((a) => [a.execTokensIn, a.judgeTokensIn])
  );
  const totalTokensOut = sumNullable(
    allUsedAttempts.flatMap((a) => [a.execTokensOut, a.judgeTokensOut])
  );
  const totalDurationMs = sumNullable(
    allUsedAttempts.flatMap((a) => [a.execDurationMs, a.judgeDurationMs])
  );

  return {
    versionAId,
    versionBId,
    split,
    runsPerCase,
    verdict,
    gapPoints,
    ciLow,
    ciHigh,
    passRateA,
    passRateB,
    pairedCases,
    totalCases: splitCases.length,
    errorRateA,
    errorRateB,
    errorCountA,
    errorCountB,
    totalAttemptsA,
    totalAttemptsB,
    totalTokensIn,
    totalTokensOut,
    totalDurationMs,
    weakJudgeWarning: weakJudgeKappa != null && weakJudgeKappa < 0.4,
    perCase,
  };
}

// ─── 50/50 Dev / Held-Out Split ──────────────────────────────────────────────

/**
 * Randomly assign test cases 50/50 into `dev` and `held_out` once.
 * Refuses to re-split if any test case is already `held_out` unless `force: true`.
 */
export function splitTestCases(
  testCases: Pick<TestCase, 'id' | 'split'>[],
  options?: SplitTestCasesOptions
): SplitTestCasesResult {
  if (!options?.force && testCases.some((tc) => tc.split === 'held_out')) {
    throw new Error(
      'Test cases already contain held_out assignments. Pass force: true to re-split.'
    );
  }

  const shuffled = [...testCases];
  const rng = options?.seed !== undefined ? createPrng(options.seed) : Math.random;

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  const devCount = Math.ceil(shuffled.length / 2);
  const heldOutCount = Math.floor(shuffled.length / 2);

  const updates = shuffled.map((tc, index) => ({
    id: tc.id,
    split: (index < devCount ? 'dev' : 'held_out') as TestSplit,
  }));

  return { updates, devCount, heldOutCount };
}

// ─── Judge Calibration Metrics ───────────────────────────────────────────────

/**
 * Map Cohen's Kappa score to its interpretation band.
 */
export function getKappaBand(kappa: number): KappaBand {
  if (kappa < 0.4) return 'weak';
  if (kappa < 0.6) return 'fair';
  if (kappa <= 0.8) return 'good';
  return 'very_good';
}

/**
 * Compute raw agreement and Cohen's Kappa between human labels and AI judge
 * verdicts. Judge `'error'` attempts are excluded and counted separately.
 */
export function computeJudgeAgreement(pairs: JudgeAgreementPair[]): JudgeAgreementResult {
  let errorCount = 0;
  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;

  for (const pair of pairs) {
    if (pair.judge === 'error') {
      errorCount += 1;
      continue;
    }

    if (pair.human === 'pass' && pair.judge === 'pass') tp += 1;
    else if (pair.human === 'fail' && pair.judge === 'fail') tn += 1;
    else if (pair.human === 'fail' && pair.judge === 'pass') fp += 1;
    else fn += 1;
  }

  const sampleSize = tp + tn + fp + fn;
  if (sampleSize === 0) {
    return {
      sampleSize: 0,
      errorCount,
      rawAgreement: 0,
      cohensKappa: 0,
      kappaBand: 'weak',
    };
  }

  const rawAgreement = (tp + tn) / sampleSize;
  const pHumanPass = (tp + fn) / sampleSize;
  const pHumanFail = (fp + tn) / sampleSize;
  const pJudgePass = (tp + fp) / sampleSize;
  const pJudgeFail = (fn + tn) / sampleSize;
  const pExpected = pHumanPass * pJudgePass + pHumanFail * pJudgeFail;
  const denominator = 1 - pExpected;

  const cohensKappa = normalizeZero(
    denominator === 0 ? (rawAgreement === 1 ? 1 : 0) : (rawAgreement - pExpected) / denominator
  );

  return {
    sampleSize,
    errorCount,
    rawAgreement,
    cohensKappa,
    kappaBand: getKappaBand(cohensKappa),
  };
}

/**
 * Compute flip rate between paired judge runs (order-swap or plain repeat).
 * Pairs where either side errored are excluded and counted separately.
 */
export function computeFlipRate(pairs: FlipRatePair[]): FlipRateResult {
  let errorCount = 0;
  let validPairs = 0;
  let flips = 0;

  for (const pair of pairs) {
    if (pair.baseline === 'error' || pair.comparison === 'error') {
      errorCount += 1;
      continue;
    }
    validPairs += 1;
    if (pair.baseline !== pair.comparison) {
      flips += 1;
    }
  }

  return {
    flipRate: validPairs === 0 ? 0 : flips / validPairs,
    flips,
    validPairs,
    errorCount,
  };
}
