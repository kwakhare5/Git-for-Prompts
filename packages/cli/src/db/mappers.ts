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

function readString(row: RawRow, key: string): string {
  const val = row[key];
  if (typeof val !== 'string') {
    throw new Error(`Expected string column "${key}", received ${typeof val}`);
  }
  return val;
}

function readNullableString(row: RawRow, key: string): string | null {
  const val = row[key];
  if (val === null || val === undefined) return null;
  if (typeof val !== 'string') {
    throw new Error(`Expected nullable string column "${key}", received ${typeof val}`);
  }
  return val;
}

function readNumber(row: RawRow, key: string): number {
  const val = row[key];
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) {
    throw new Error(`Expected finite number column "${key}", received ${String(val)}`);
  }
  return num;
}

function readNullableNumber(row: RawRow, key: string): number | null {
  const val = row[key];
  if (val === null || val === undefined) return null;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) {
    throw new Error(`Expected nullable finite number column "${key}", received ${String(val)}`);
  }
  return num;
}

function readEnum<T extends string>(row: RawRow, key: string, allowed: readonly T[]): T {
  const val = readString(row, key);
  if ((allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  throw new Error(`Unexpected value "${val}" for column "${key}"`);
}

export function parseBundle(raw: string | null): PromptBundle | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as PromptBundle;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseVariables(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

export function mapPrompt(row: RawRow): Prompt & { cloudPromptId: string | null } {
  return {
    id: readString(row, 'id'),
    name: readString(row, 'name'),
    description: readNullableString(row, 'description'),
    currentVersionId: readNullableString(row, 'current_version_id'),
    cloudPromptId: readNullableString(row, 'cloud_prompt_id'),
    createdAt: readString(row, 'created_at'),
    updatedAt: readString(row, 'updated_at'),
  };
}

export function mapVersion(row: RawRow): Version {
  return {
    id: readString(row, 'id'),
    promptId: readString(row, 'prompt_id'),
    versionNumber: readNumber(row, 'version_number'),
    content: readString(row, 'content'),
    bundle: parseBundle(readNullableString(row, 'bundle')),
    commitMessage: readNullableString(row, 'commit_message'),
    variables: parseVariables(readNullableString(row, 'variables')),
    createdBy: readString(row, 'created_by'),
    createdAt: readString(row, 'created_at'),
  };
}

export function mapTestCase(row: RawRow): TestCase {
  const rawSplit = readNullableString(row, 'split');
  const split: TestSplit = rawSplit === 'held_out' ? 'held_out' : 'dev';
  return {
    id: readString(row, 'id'),
    promptId: readString(row, 'prompt_id'),
    name: readString(row, 'name'),
    inputText: readString(row, 'input_text'),
    expectedCriteria: readString(row, 'expected_criteria'),
    split,
    createdAt: readString(row, 'created_at'),
  };
}

export function mapAttempt(row: RawRow): Attempt {
  return {
    id: readString(row, 'id'),
    versionId: readString(row, 'version_id'),
    testCaseId: readString(row, 'test_case_id'),
    runNumber: readNumber(row, 'run_number'),
    status: readEnum<AttemptStatus>(row, 'status', ['pass', 'fail', 'error']),
    actualOutput: readNullableString(row, 'actual_output'),
    judgeReason: readNullableString(row, 'judge_reason'),
    errorMessage: readNullableString(row, 'error_message'),
    execModel: readNullableString(row, 'exec_model'),
    judgeModel: readNullableString(row, 'judge_model'),
    execTokensIn: readNullableNumber(row, 'exec_tokens_in'),
    execTokensOut: readNullableNumber(row, 'exec_tokens_out'),
    judgeTokensIn: readNullableNumber(row, 'judge_tokens_in'),
    judgeTokensOut: readNullableNumber(row, 'judge_tokens_out'),
    execDurationMs: readNullableNumber(row, 'exec_duration_ms'),
    judgeDurationMs: readNullableNumber(row, 'judge_duration_ms'),
    createdAt: readString(row, 'created_at'),
  };
}

export function mapHumanLabel(row: RawRow): HumanLabel {
  return {
    id: readString(row, 'id'),
    attemptId: readString(row, 'attempt_id'),
    label: readEnum<HumanLabelValue>(row, 'label', ['pass', 'fail']),
    createdAt: readString(row, 'created_at'),
  };
}

export function mapJudgeCheck(row: RawRow): JudgeCheck {
  return {
    id: readString(row, 'id'),
    promptId: readString(row, 'prompt_id'),
    judgeModel: readString(row, 'judge_model'),
    sampleSize: readNumber(row, 'sample_size'),
    rawAgreement: readNumber(row, 'raw_agreement'),
    cohensKappa: readNumber(row, 'cohens_kappa'),
    orderSwapFlipRate: readNumber(row, 'order_swap_flip_rate'),
    repeatFlipRate: readNumber(row, 'repeat_flip_rate'),
    tokensIn: readNullableNumber(row, 'tokens_in'),
    tokensOut: readNullableNumber(row, 'tokens_out'),
    durationMs: readNullableNumber(row, 'duration_ms'),
    createdAt: readString(row, 'created_at'),
  };
}

export function mapCompareReport(row: RawRow): CompareReport {
  return {
    id: readString(row, 'id'),
    promptId: readString(row, 'prompt_id'),
    versionAId: readString(row, 'version_a_id'),
    versionBId: readString(row, 'version_b_id'),
    split: readEnum<TestSplit>(row, 'split', ['dev', 'held_out']),
    runsPerCase: readNumber(row, 'runs_per_case'),
    verdict: readEnum<CompareVerdict>(row, 'verdict', ['BETTER', 'WORSE', 'CANT_TELL', 'UNRELIABLE']),
    gapPoints: readNumber(row, 'gap_points'),
    ciLow: readNumber(row, 'ci_low'),
    ciHigh: readNumber(row, 'ci_high'),
    errorRateA: readNumber(row, 'error_rate_a'),
    errorRateB: readNumber(row, 'error_rate_b'),
    totalTokensIn: readNullableNumber(row, 'total_tokens_in'),
    totalTokensOut: readNullableNumber(row, 'total_tokens_out'),
    totalDurationMs: readNullableNumber(row, 'total_duration_ms'),
    weakJudgeWarning: readNumber(row, 'weak_judge_warning') === 1,
    createdAt: readString(row, 'created_at'),
  };
}

export function mapHeldOutRun(row: RawRow): HeldOutRun {
  return {
    id: readString(row, 'id'),
    promptId: readString(row, 'prompt_id'),
    versionId: readString(row, 'version_id'),
    compareReportId: readNullableString(row, 'compare_report_id'),
    createdAt: readString(row, 'created_at'),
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
