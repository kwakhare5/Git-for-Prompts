import type { Database, SqlValue } from 'sql.js';
import type {
  Attempt,
  AttemptStatus,
  CompareReport,
  CompareVerdict,
  HeldOutRun,
  HumanLabel,
  HumanLabelValue,
  JudgeCheck,
  Prompt,
  PromptBundle,
  TestCase,
  TestSplit,
  Version,
} from '@gfp/core';

export type RawRow = Record<string, unknown>;

export function parseBundle(raw: string | null): PromptBundle | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PromptBundle;
  } catch {
    return null;
  }
}

export function parseVariables(raw: string | null): string[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export function mapPrompt(row: RawRow): Prompt & { cloudPromptId: string | null } {
  return {
    id: row['id'] as string,
    name: row['name'] as string,
    description: (row['description'] as string) ?? null,
    currentVersionId: (row['current_version_id'] as string) ?? null,
    cloudPromptId: (row['cloud_prompt_id'] as string) ?? null,
    createdAt: row['created_at'] as string,
    updatedAt: row['updated_at'] as string,
  };
}

export function mapVersion(row: RawRow): Version {
  return {
    id: row['id'] as string,
    promptId: row['prompt_id'] as string,
    versionNumber: row['version_number'] as number,
    content: row['content'] as string,
    bundle: parseBundle(row['bundle'] as string | null),
    commitMessage: (row['commit_message'] as string) ?? null,
    variables: parseVariables(row['variables'] as string | null),
    createdBy: row['created_by'] as string,
    createdAt: row['created_at'] as string,
  };
}

export function mapTestCase(row: RawRow): TestCase {
  return {
    id: row['id'] as string,
    promptId: row['prompt_id'] as string,
    name: row['name'] as string,
    inputText: row['input_text'] as string,
    expectedCriteria: row['expected_criteria'] as string,
    split: ((row['split'] as string) ?? 'dev') as TestSplit,
    createdAt: row['created_at'] as string,
  };
}

export function mapAttempt(row: RawRow): Attempt {
  return {
    id: row['id'] as string,
    versionId: row['version_id'] as string,
    testCaseId: row['test_case_id'] as string,
    runNumber: Number(row['run_number']),
    status: row['status'] as AttemptStatus,
    actualOutput: (row['actual_output'] as string) ?? null,
    judgeReason: (row['judge_reason'] as string) ?? null,
    errorMessage: (row['error_message'] as string) ?? null,
    execModel: (row['exec_model'] as string) ?? null,
    judgeModel: (row['judge_model'] as string) ?? null,
    execTokensIn: row['exec_tokens_in'] === null ? null : Number(row['exec_tokens_in']),
    execTokensOut: row['exec_tokens_out'] === null ? null : Number(row['exec_tokens_out']),
    judgeTokensIn: row['judge_tokens_in'] === null ? null : Number(row['judge_tokens_in']),
    judgeTokensOut: row['judge_tokens_out'] === null ? null : Number(row['judge_tokens_out']),
    execDurationMs: row['exec_duration_ms'] === null ? null : Number(row['exec_duration_ms']),
    judgeDurationMs: row['judge_duration_ms'] === null ? null : Number(row['judge_duration_ms']),
    createdAt: row['created_at'] as string,
  };
}

export function mapHumanLabel(row: RawRow): HumanLabel {
  return {
    id: row['id'] as string,
    attemptId: row['attempt_id'] as string,
    label: row['label'] as HumanLabelValue,
    createdAt: row['created_at'] as string,
  };
}

export function mapJudgeCheck(row: RawRow): JudgeCheck {
  return {
    id: row['id'] as string,
    promptId: row['prompt_id'] as string,
    judgeModel: row['judge_model'] as string,
    sampleSize: Number(row['sample_size']),
    rawAgreement: Number(row['raw_agreement']),
    cohensKappa: Number(row['cohens_kappa']),
    orderSwapFlipRate: Number(row['order_swap_flip_rate']),
    repeatFlipRate: Number(row['repeat_flip_rate']),
    tokensIn: row['tokens_in'] === null ? null : Number(row['tokens_in']),
    tokensOut: row['tokens_out'] === null ? null : Number(row['tokens_out']),
    durationMs: row['duration_ms'] === null ? null : Number(row['duration_ms']),
    createdAt: row['created_at'] as string,
  };
}

export function mapCompareReport(row: RawRow): CompareReport {
  return {
    id: row['id'] as string,
    promptId: row['prompt_id'] as string,
    versionAId: row['version_a_id'] as string,
    versionBId: row['version_b_id'] as string,
    split: row['split'] as TestSplit,
    runsPerCase: Number(row['runs_per_case']),
    verdict: row['verdict'] as CompareVerdict,
    gapPoints: Number(row['gap_points']),
    ciLow: Number(row['ci_low']),
    ciHigh: Number(row['ci_high']),
    errorRateA: Number(row['error_rate_a']),
    errorRateB: Number(row['error_rate_b']),
    totalTokensIn: row['total_tokens_in'] === null ? null : Number(row['total_tokens_in']),
    totalTokensOut: row['total_tokens_out'] === null ? null : Number(row['total_tokens_out']),
    totalDurationMs: row['total_duration_ms'] === null ? null : Number(row['total_duration_ms']),
    weakJudgeWarning: Number(row['weak_judge_warning']) === 1,
    createdAt: row['created_at'] as string,
  };
}

export function mapHeldOutRun(row: RawRow): HeldOutRun {
  return {
    id: row['id'] as string,
    promptId: row['prompt_id'] as string,
    versionId: row['version_id'] as string,
    compareReportId: (row['compare_report_id'] as string) ?? null,
    createdAt: row['created_at'] as string,
  };
}

/**
 * Run a SELECT query and return results as an array of row objects.
 * sql.js returns column-oriented data; this converts to row-oriented.
 */
export function query(db: Database, sql: string, params: SqlValue[] = []): RawRow[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);

  const rows: RawRow[] = [];
  while (stmt.step()) {
    const columns = stmt.getColumnNames();
    const values = stmt.get();
    const row: RawRow = {};
    for (let i = 0; i < columns.length; i++) {
      row[columns[i]] = values[i];
    }
    rows.push(row);
  }
  stmt.free();
  return rows;
}
