/**
 * Storage — adapter interface for prompt persistence and honest eval data.
 *
 * Both the cloud (Drizzle + Postgres) and local (sql.js SQLite) storage
 * layers implement this interface. @gfp/core never imports any specific
 * database driver — it only depends on this contract.
 */

import type { PromptBundle } from './bundle.js';

// ─── Shared entity types ─────────────────────────────────────────────────────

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
  content: string;
  bundle: PromptBundle | null;
  commitMessage: string | null;
  variables: string[];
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
  repeatFlipRate: number;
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

// ─── Storage adapter interface ───────────────────────────────────────────────

export interface StorageAdapter {
  // Prompts
  getPrompt(id: string): Promise<Prompt | null>;
  getPromptByName(name: string): Promise<Prompt | null>;
  listPrompts(): Promise<Prompt[]>;
  createPrompt(prompt: Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>): Promise<Prompt>;

  // Versions
  getVersion(id: string): Promise<Version | null>;
  getVersionByNumber(promptId: string, versionNumber: number): Promise<Version | null>;
  getLatestVersion(promptId: string): Promise<Version | null>;
  listVersions(promptId: string): Promise<Version[]>;
  insertVersion(version: Omit<Version, 'id' | 'createdAt'>): Promise<Version>;

  // Test cases
  listTestCases(promptId: string, split?: TestSplit): Promise<TestCase[]>;
  createTestCase(testCase: NewTestCaseInput): Promise<TestCase>;
  bulkCreateTestCases(testCases: NewTestCaseInput[]): Promise<TestCase[]>;
  updateTestCaseSplits(updates: { id: string; split: TestSplit }[]): Promise<void>;
  deleteTestCase(id: string): Promise<void>;

  // Attempts (append-only repeat evaluations)
  listAttempts(versionId: string, testCaseId?: string): Promise<Attempt[]>;
  insertAttempts(attempts: NewAttemptInput[]): Promise<Attempt[]>;

  // Human labels
  listHumanLabelsForPrompt(promptId: string): Promise<(HumanLabel & { attempt: Attempt })[]>;
  upsertHumanLabel(attemptId: string, label: HumanLabelValue): Promise<HumanLabel>;

  // Judge checks
  listJudgeChecks(promptId: string): Promise<JudgeCheck[]>;
  getLatestJudgeCheck(promptId: string, judgeModel?: string): Promise<JudgeCheck | null>;
  insertJudgeCheck(check: NewJudgeCheckInput): Promise<JudgeCheck>;

  // Compare reports
  listCompareReports(promptId: string): Promise<CompareReport[]>;
  insertCompareReport(report: NewCompareReportInput): Promise<CompareReport>;

  // Held-out runs
  listHeldOutRuns(promptId: string): Promise<HeldOutRun[]>;
  insertHeldOutRun(run: NewHeldOutRunInput): Promise<HeldOutRun>;
}
