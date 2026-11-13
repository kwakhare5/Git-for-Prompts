/**
 * SQLite storage adapter — implements @gfp/core StorageAdapter using sql.js.
 *
 * All data is persisted to disk via manual save after each write operation.
 */

import initSqlJs, { type Database } from 'sql.js';
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'fs';
import { randomUUID } from 'crypto';
import type {
  Attempt,
  CompareReport,
  HeldOutRun,
  HumanLabel,
  HumanLabelValue,
  JudgeCheck,
  NewAttemptInput,
  NewCompareReportInput,
  NewHeldOutRunInput,
  NewJudgeCheckInput,
  NewTestCaseInput,
  Prompt,
  PromptBundle,
  StorageAdapter,
  TestCase,
  TestSplit,
  Version,
} from '@gfp/core';
import { runMigrations } from './migrations.js';
import { acquireWriterLock } from './writer-lock.js';
import {
  query,
  mapPrompt,
  mapVersion,
  mapTestCase,
  mapAttempt,
  mapHumanLabel,
  mapJudgeCheck,
  mapCompareReport,
  mapHeldOutRun,
} from './mappers.js';

function replaceSnapshot(tempPath: string, dbPath: string): void {
  for (let retries = 0; ; retries++) {
    try {
      renameSync(tempPath, dbPath);
      return;
    } catch (error) {
      if (process.platform !== 'win32' || retries === 10
        || !(error instanceof Error && 'code' in error)
        || (error.code !== 'EPERM' && error.code !== 'EBUSY' && error.code !== 'EACCES')) {
        throw error;
      }
      // A Windows reader can briefly prevent replacement while readFileSync
      // has the old snapshot open. Keep it intact while we retry.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

function saveSnapshot(dbPath: string, data: Uint8Array): void {
  const tempPath = `${dbPath}.${randomUUID()}.tmp`;
  const fd = openSync(tempPath, 'wx', 0o600);
  try {
    try {
      writeFileSync(fd, data);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    replaceSnapshot(tempPath, dbPath);
  } finally {
    rmSync(tempPath, { force: true });
  }
}

export async function createSqliteAdapter(
  dbPath: string,
  mode: 'read' | 'write'
): Promise<SqliteStorageAdapter> {
  const release = mode === 'write' ? acquireWriterLock(dbPath) : undefined;
  let db: Database | undefined;
  try {
    const SQL = await initSqlJs();
    const exists = existsSync(dbPath);
    db = exists ? new SQL.Database(readFileSync(dbPath)) : new SQL.Database();
    db.run('PRAGMA journal_mode = WAL');
    db.run('PRAGMA foreign_keys = ON');
    runMigrations(db);

    if (mode === 'read') {
      db.run('PRAGMA query_only = ON');
    } else if (!exists) {
      saveSnapshot(dbPath, db.export());
    }
    return new SqliteStorageAdapter(db, dbPath, release);
  } catch (error) {
    try {
      db?.close();
    } finally {
      release?.();
    }
    throw error;
  }
}

export class SqliteStorageAdapter implements StorageAdapter {
  private saveFailed = false;

  constructor(
    private db: Database,
    private dbPath: string,
    private releaseWriter?: () => void
  ) {}

  private save(): void {
    if (this.saveFailed) {
      throw new Error('A previous save failed. Retry the command to reopen the local database.');
    }
    try {
      saveSnapshot(this.dbPath, this.db.export());
    } catch (error) {
      this.saveFailed = true;
      throw error;
    }
  }

  close(): void {
    try {
      this.db.close();
    } finally {
      this.releaseWriter?.();
    }
  }

  // ── Prompts ──

  async getPrompt(id: string): Promise<(Prompt & { cloudPromptId: string | null }) | null> {
    const rows = query(this.db, 'SELECT * FROM prompts WHERE id = ?', [id]);
    return rows.length > 0 ? mapPrompt(rows[0]) : null;
  }

  async getPromptByName(name: string): Promise<(Prompt & { cloudPromptId: string | null }) | null> {
    const rows = query(this.db, 'SELECT * FROM prompts WHERE name = ?', [name]);
    return rows.length > 0 ? mapPrompt(rows[0]) : null;
  }

  async listPrompts(): Promise<(Prompt & { cloudPromptId: string | null })[]> {
    const rows = query(this.db, 'SELECT * FROM prompts ORDER BY updated_at DESC');
    return rows.map(mapPrompt);
  }

  async createPrompt(
    prompt:
      | Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>
      | { name: string; description?: string | null; currentVersionId?: string | null }
  ): Promise<Prompt & { cloudPromptId: string | null }> {
    const id = randomUUID();
    this.db.run(
      'INSERT INTO prompts (id, name, description, current_version_id) VALUES (?, ?, ?, ?)',
      [id, prompt.name, prompt.description ?? null, prompt.currentVersionId ?? null]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM prompts WHERE id = ?', [id]);
    return mapPrompt(rows[0]);
  }

  setCloudPromptId(localPromptId: string, cloudPromptId: string): void {
    this.db.run(
      "UPDATE prompts SET cloud_prompt_id = ?, updated_at = datetime('now') WHERE id = ?",
      [cloudPromptId, localPromptId]
    );
    this.save();
  }

  // ── Versions ──

  async getVersion(id: string): Promise<Version | null> {
    const rows = query(this.db, 'SELECT * FROM versions WHERE id = ?', [id]);
    return rows.length > 0 ? mapVersion(rows[0]) : null;
  }

  async getVersionByNumber(promptId: string, versionNumber: number): Promise<Version | null> {
    const rows = query(
      this.db,
      'SELECT * FROM versions WHERE prompt_id = ? AND version_number = ?',
      [promptId, versionNumber]
    );
    return rows.length > 0 ? mapVersion(rows[0]) : null;
  }

  async getLatestVersion(promptId: string): Promise<Version | null> {
    const rows = query(
      this.db,
      'SELECT * FROM versions WHERE prompt_id = ? ORDER BY version_number DESC LIMIT 1',
      [promptId]
    );
    return rows.length > 0 ? mapVersion(rows[0]) : null;
  }

  async listVersions(promptId: string): Promise<Version[]> {
    const rows = query(
      this.db,
      'SELECT * FROM versions WHERE prompt_id = ? ORDER BY version_number DESC',
      [promptId]
    );
    return rows.map(mapVersion);
  }

  async insertVersion(version: {
    promptId: string;
    content: string;
    versionNumber?: number;
    bundle?: PromptBundle | null;
    commitMessage?: string | null;
    variables?: string[];
    createdBy?: string;
  }): Promise<Version> {
    const id = randomUUID();
    let versionNumber = version.versionNumber;
    if (typeof versionNumber !== 'number') {
      const rows = query(
        this.db,
        'SELECT COALESCE(MAX(version_number), 0) + 1 AS next_ver FROM versions WHERE prompt_id = ?',
        [version.promptId]
      );
      versionNumber = Number(rows[0]?.['next_ver'] ?? 1);
    }

    const bundleStr = version.bundle ? JSON.stringify(version.bundle) : null;
    const variablesStr = JSON.stringify(version.variables ?? []);
    const commitMsg = version.commitMessage ?? null;
    const createdBy = version.createdBy ?? 'local';

    this.db.run(
      `INSERT INTO versions (id, prompt_id, version_number, content, bundle, commit_message, variables, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, version.promptId, versionNumber, version.content, bundleStr, commitMsg, variablesStr, createdBy]
    );

    this.db.run(
      "UPDATE prompts SET current_version_id = ?, updated_at = datetime('now') WHERE id = ?",
      [id, version.promptId]
    );

    this.save();
    const rows = query(this.db, 'SELECT * FROM versions WHERE id = ?', [id]);
    return mapVersion(rows[0]);
  }

  // ── Test cases ──

  async listTestCases(promptId: string, split?: TestSplit): Promise<TestCase[]> {
    const rows = split
      ? query(
          this.db,
          'SELECT * FROM test_cases WHERE prompt_id = ? AND split = ? ORDER BY created_at ASC',
          [promptId, split]
        )
      : query(
          this.db,
          'SELECT * FROM test_cases WHERE prompt_id = ? ORDER BY created_at ASC',
          [promptId]
        );
    return rows.map(mapTestCase);
  }

  async createTestCase(testCase: NewTestCaseInput): Promise<TestCase> {
    const id = randomUUID();
    const split = testCase.split ?? 'dev';
    this.db.run(
      'INSERT INTO test_cases (id, prompt_id, name, input_text, expected_criteria, split) VALUES (?, ?, ?, ?, ?, ?)',
      [id, testCase.promptId, testCase.name, testCase.inputText, testCase.expectedCriteria, split]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM test_cases WHERE id = ?', [id]);
    return mapTestCase(rows[0]);
  }

  async bulkCreateTestCases(items: NewTestCaseInput[]): Promise<TestCase[]> {
    const created: TestCase[] = [];
    for (const tc of items) {
      const id = randomUUID();
      const split = tc.split ?? 'dev';
      this.db.run(
        'INSERT INTO test_cases (id, prompt_id, name, input_text, expected_criteria, split) VALUES (?, ?, ?, ?, ?, ?)',
        [id, tc.promptId, tc.name, tc.inputText, tc.expectedCriteria, split]
      );
      const rows = query(this.db, 'SELECT * FROM test_cases WHERE id = ?', [id]);
      created.push(mapTestCase(rows[0]));
    }
    this.save();
    return created;
  }

  async updateTestCaseSplits(updates: { id: string; split: TestSplit }[]): Promise<void> {
    for (const u of updates) {
      this.db.run('UPDATE test_cases SET split = ? WHERE id = ?', [u.split, u.id]);
    }
    this.save();
  }

  async deleteTestCase(id: string): Promise<void> {
    this.db.run('DELETE FROM test_cases WHERE id = ?', [id]);
    this.save();
  }

  // ── Attempts ──

  async listAttempts(versionId: string, testCaseId?: string): Promise<Attempt[]> {
    const rows = testCaseId
      ? query(
          this.db,
          'SELECT * FROM attempts WHERE version_id = ? AND test_case_id = ? ORDER BY run_number ASC, created_at ASC',
          [versionId, testCaseId]
        )
      : query(
          this.db,
          'SELECT * FROM attempts WHERE version_id = ? ORDER BY run_number ASC, created_at ASC',
          [versionId]
        );
    return rows.map(mapAttempt);
  }

  async insertAttempts(items: NewAttemptInput[]): Promise<Attempt[]> {
    const inserted: Attempt[] = [];
    for (const item of items) {
      const id = randomUUID();
      this.db.run(
        `INSERT INTO attempts (
           id, version_id, test_case_id, run_number, status,
           actual_output, judge_reason, error_message,
           exec_model, judge_model,
           exec_tokens_in, exec_tokens_out, judge_tokens_in, judge_tokens_out,
           exec_duration_ms, judge_duration_ms
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          item.versionId,
          item.testCaseId,
          item.runNumber,
          item.status,
          item.actualOutput,
          item.judgeReason,
          item.errorMessage,
          item.execModel,
          item.judgeModel,
          item.execTokensIn,
          item.execTokensOut,
          item.judgeTokensIn,
          item.judgeTokensOut,
          item.execDurationMs,
          item.judgeDurationMs,
        ]
      );
      const rows = query(this.db, 'SELECT * FROM attempts WHERE id = ?', [id]);
      inserted.push(mapAttempt(rows[0]));
    }
    this.save();
    return inserted;
  }

  // ── Human labels ──

  async listHumanLabelsForPrompt(promptId: string): Promise<(HumanLabel & { attempt: Attempt })[]> {
    const rows = query(
      this.db,
      `SELECT hl.id AS hl_id, hl.attempt_id AS hl_attempt_id, hl.label AS hl_label, hl.created_at AS hl_created_at,
              a.*
       FROM human_labels hl
       INNER JOIN attempts a ON a.id = hl.attempt_id
       INNER JOIN versions v ON v.id = a.version_id
       WHERE v.prompt_id = ?
       ORDER BY hl.created_at DESC`,
      [promptId]
    );
    return rows.map((row) => ({
      ...mapHumanLabel({
        id: row['hl_id'],
        attempt_id: row['hl_attempt_id'],
        label: row['hl_label'],
        created_at: row['hl_created_at'],
      }),
      attempt: mapAttempt(row),
    }));
  }

  async upsertHumanLabel(attemptId: string, label: HumanLabelValue): Promise<HumanLabel> {
    const id = randomUUID();
    this.db.run(
      `INSERT INTO human_labels (id, attempt_id, label)
       VALUES (?, ?, ?)
       ON CONFLICT(attempt_id) DO UPDATE SET
         label = excluded.label,
         created_at = datetime('now')`,
      [id, attemptId, label]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM human_labels WHERE attempt_id = ?', [attemptId]);
    return mapHumanLabel(rows[0]);
  }

  // ── Judge checks ──

  async listJudgeChecks(promptId: string): Promise<JudgeCheck[]> {
    const rows = query(
      this.db,
      'SELECT * FROM judge_checks WHERE prompt_id = ? ORDER BY created_at DESC',
      [promptId]
    );
    return rows.map(mapJudgeCheck);
  }

  async getLatestJudgeCheck(promptId: string, judgeModel?: string): Promise<JudgeCheck | null> {
    const rows = judgeModel === undefined
      ? query(this.db, 'SELECT * FROM judge_checks WHERE prompt_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', [promptId])
      : query(this.db,
        'SELECT * FROM judge_checks WHERE prompt_id = ? AND judge_model = ? AND sample_size > 0 ORDER BY created_at DESC, rowid DESC LIMIT 1',
        [promptId, judgeModel]
      );
    return rows.length > 0 ? mapJudgeCheck(rows[0]) : null;
  }

  async insertJudgeCheck(check: NewJudgeCheckInput): Promise<JudgeCheck> {
    const id = randomUUID();
    this.db.run(
      `INSERT INTO judge_checks (
         id, prompt_id, judge_model, sample_size, raw_agreement, cohens_kappa,
         order_swap_flip_rate, repeat_flip_rate, tokens_in, tokens_out, duration_ms
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        check.promptId,
        check.judgeModel,
        check.sampleSize,
        check.rawAgreement,
        check.cohensKappa,
        check.orderSwapFlipRate,
        check.repeatFlipRate,
        check.tokensIn,
        check.tokensOut,
        check.durationMs,
      ]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM judge_checks WHERE id = ?', [id]);
    return mapJudgeCheck(rows[0]);
  }

  // ── Compare reports ──

  async listCompareReports(promptId: string): Promise<CompareReport[]> {
    const rows = query(
      this.db,
      'SELECT * FROM compare_reports WHERE prompt_id = ? ORDER BY created_at DESC',
      [promptId]
    );
    return rows.map(mapCompareReport);
  }

  async insertCompareReport(report: NewCompareReportInput): Promise<CompareReport> {
    const id = randomUUID();
    this.db.run(
      `INSERT INTO compare_reports (
         id, prompt_id, version_a_id, version_b_id, split, runs_per_case, verdict,
         gap_points, ci_low, ci_high, error_rate_a, error_rate_b,
         total_tokens_in, total_tokens_out, total_duration_ms, weak_judge_warning
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        report.promptId,
        report.versionAId,
        report.versionBId,
        report.split,
        report.runsPerCase,
        report.verdict,
        report.gapPoints,
        report.ciLow,
        report.ciHigh,
        report.errorRateA,
        report.errorRateB,
        report.totalTokensIn,
        report.totalTokensOut,
        report.totalDurationMs,
        report.weakJudgeWarning ? 1 : 0,
      ]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM compare_reports WHERE id = ?', [id]);
    return mapCompareReport(rows[0]);
  }

  // ── Held-out runs ──

  async listHeldOutRuns(promptId: string): Promise<HeldOutRun[]> {
    const rows = query(
      this.db,
      'SELECT * FROM held_out_runs WHERE prompt_id = ? ORDER BY created_at DESC',
      [promptId]
    );
    return rows.map(mapHeldOutRun);
  }

  async insertHeldOutRun(run: NewHeldOutRunInput): Promise<HeldOutRun> {
    const id = randomUUID();
    this.db.run(
      'INSERT INTO held_out_runs (id, prompt_id, version_id, compare_report_id) VALUES (?, ?, ?, ?)',
      [id, run.promptId, run.versionId, run.compareReportId]
    );
    this.save();
    const rows = query(this.db, 'SELECT * FROM held_out_runs WHERE id = ?', [id]);
    return mapHeldOutRun(rows[0]);
  }
}
