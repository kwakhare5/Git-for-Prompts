import type { PromptBundle } from './bundle.js';

export type TestSplit = 'dev' | 'held_out';
export type AttemptStatus = 'pass' | 'fail' | 'error';
export type HumanLabelValue = 'pass' | 'fail';
export type CompareVerdict = 'BETTER' | 'WORSE' | 'CANT_TELL' | 'UNRELIABLE';

export type Prompt = {
  id: string;
  name: string;
  description: string | null;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Version = {
  id: string;
  promptId: string;
  versionNumber: number;
  bundle: PromptBundle;
  commitMessage: string | null;
  createdBy: string;
  createdAt: string;
};

export type TestCase = {
  id: string;
  promptId: string;
  name: string;
  inputText: string;
  expectedCriteria: string;
  split: TestSplit;
  createdAt: string;
};

export type Attempt = {
  id: string;
  versionId: string;
  testCaseId: string;
  runNumber: number;
  status: AttemptStatus;
  actualOutput: string | null;
  judgeReason: string | null;
  errorMessage: string | null;
  execModel: string | null;
  judgeModel: string | null;
  execTokensIn: number | null;
  execTokensOut: number | null;
  judgeTokensIn: number | null;
  judgeTokensOut: number | null;
  execDurationMs: number | null;
  judgeDurationMs: number | null;
  createdAt: string;
};

export type HumanLabel = {
  id: string;
  attemptId: string;
  label: HumanLabelValue;
  createdAt: string;
};

export type JudgeCheck = {
  id: string;
  promptId: string;
  judgeModel: string;
  sampleSize: number;
  rawAgreement: number;
  cohensKappa: number;
  orderSwapFlipRate: number;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  createdAt: string;
};

export type CompareReport = {
  id: string;
  promptId: string;
  versionAId: string;
  versionBId: string;
  split: TestSplit;
  runsPerCase: number;
  verdict: CompareVerdict;
  gapPoints: number;
  ciLow: number;
  ciHigh: number;
  errorRateA: number;
  errorRateB: number;
  totalTokensIn: number | null;
  totalTokensOut: number | null;
  totalDurationMs: number | null;
  weakJudgeWarning: boolean;
  createdAt: string;
};

export type HeldOutRun = {
  id: string;
  promptId: string;
  versionId: string;
  compareReportId: string | null;
  createdAt: string;
};

export type NewTestCaseInput = {
  promptId: string;
  name: string;
  inputText: string;
  expectedCriteria: string;
  split?: TestSplit;
};

export type NewAttemptInput = Omit<Attempt, 'id' | 'createdAt'>;
export type NewJudgeCheckInput = Omit<JudgeCheck, 'id' | 'createdAt'>;
export type NewCompareReportInput = Omit<CompareReport, 'id' | 'createdAt'>;
export type NewHeldOutRunInput = Omit<HeldOutRun, 'id' | 'createdAt'>;
