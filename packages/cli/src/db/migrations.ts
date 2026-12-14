import type { Database } from 'sql.js';
import { promptBundleSchema, wrapTextAsBundle } from '@gfp/core';
import { query, type RawRow } from './mappers.js';

type TableColumnInfo = {
  name: string;
  notnull: number;
};

function getTableColumns(db: Database, tableName: string): TableColumnInfo[] {
  return query(db, `PRAGMA table_info('${tableName}')`).map((row) => ({
    name: String(row['name']),
    notnull: Number(row['notnull'] ?? 0),
  }));
}

function resolveMigratedBundleJson(row: RawRow): string {
  const rawBundle = row['bundle'];
  if (typeof rawBundle === 'string' && rawBundle.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(rawBundle);
      const validated = promptBundleSchema.safeParse(parsed);
      if (validated.success) {
        return JSON.stringify(validated.data);
      }
    } catch {
    }
  }
  const legacyContent = typeof row['content'] === 'string' ? row['content'] : '';
  return JSON.stringify(wrapTextAsBundle(legacyContent));
}

function migrateLegacyTables(db: Database): boolean {
  const promptCols = getTableColumns(db, 'prompts');
  const versionCols = getTableColumns(db, 'versions');
  const judgeCheckCols = getTableColumns(db, 'judge_checks');

  const needsPromptsRebuild = promptCols.some((c) => c.name === 'cloud_prompt_id');
  const bundleCol = versionCols.find((c) => c.name === 'bundle');
  const needsVersionsRebuild =
    versionCols.some((c) => c.name === 'content' || c.name === 'variables') ||
    bundleCol?.notnull === 0;
  const needsJudgeChecksRebuild = judgeCheckCols.some((c) => c.name === 'repeat_flip_rate');

  if (!needsPromptsRebuild && !needsVersionsRebuild && !needsJudgeChecksRebuild) {
    return false;
  }

  db.run('PRAGMA foreign_keys = OFF');
  try {
    db.run('BEGIN TRANSACTION');
    try {
      if (needsPromptsRebuild) {
        db.run(`
          CREATE TABLE prompts_new (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            description TEXT,
            current_version_id TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
          )
        `);
        db.run(`
          INSERT INTO prompts_new (id, name, description, current_version_id, created_at, updated_at)
          SELECT id, name, description, current_version_id, created_at, updated_at FROM prompts
        `);
        db.run('DROP TABLE prompts');
        db.run('ALTER TABLE prompts_new RENAME TO prompts');
      }

      if (needsVersionsRebuild) {
        const existingVersions = query(db, 'SELECT * FROM versions');
        db.run(`
          CREATE TABLE versions_new (
            id TEXT PRIMARY KEY,
            prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
            version_number INTEGER NOT NULL,
            bundle TEXT NOT NULL,
            commit_message TEXT,
            created_by TEXT NOT NULL DEFAULT 'local',
            created_at TEXT DEFAULT (datetime('now')),
            UNIQUE(prompt_id, version_number)
          )
        `);
        for (const row of existingVersions) {
          db.run(
            `INSERT INTO versions_new (id, prompt_id, version_number, bundle, commit_message, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, COALESCE(?, 'local'), COALESCE(?, datetime('now')))`,
            [
              String(row['id']),
              String(row['prompt_id']),
              Number(row['version_number']),
              resolveMigratedBundleJson(row),
              typeof row['commit_message'] === 'string' ? row['commit_message'] : null,
              typeof row['created_by'] === 'string' ? row['created_by'] : null,
              typeof row['created_at'] === 'string' ? row['created_at'] : null,
            ]
          );
        }
        db.run('DROP TABLE versions');
        db.run('ALTER TABLE versions_new RENAME TO versions');
        db.run('CREATE INDEX IF NOT EXISTS versions_prompt_id_idx ON versions(prompt_id)');
      }

      if (needsJudgeChecksRebuild) {
        db.run(`
          CREATE TABLE judge_checks_new (
            id TEXT PRIMARY KEY,
            prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
            judge_model TEXT NOT NULL,
            sample_size INTEGER NOT NULL,
            raw_agreement REAL NOT NULL,
            cohens_kappa REAL NOT NULL,
            order_swap_flip_rate REAL NOT NULL,
            tokens_in INTEGER,
            tokens_out INTEGER,
            duration_ms INTEGER,
            created_at TEXT DEFAULT (datetime('now'))
          )
        `);
        db.run(`
          INSERT INTO judge_checks_new (
            id, prompt_id, judge_model, sample_size, raw_agreement, cohens_kappa,
            order_swap_flip_rate, tokens_in, tokens_out, duration_ms, created_at
          )
          SELECT
            id, prompt_id, judge_model, sample_size, raw_agreement, cohens_kappa,
            order_swap_flip_rate, tokens_in, tokens_out, duration_ms, created_at
          FROM judge_checks
        `);
        db.run('DROP TABLE judge_checks');
        db.run('ALTER TABLE judge_checks_new RENAME TO judge_checks');
      }

      db.run('COMMIT');
      return true;
    } catch (error) {
      db.run('ROLLBACK');
      throw error;
    }
  } finally {
    db.run('PRAGMA foreign_keys = ON');
  }
}

export function runMigrations(db: Database): boolean {
  db.run(`
    CREATE TABLE IF NOT EXISTS prompts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      current_version_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      bundle TEXT NOT NULL,
      commit_message TEXT,
      created_by TEXT NOT NULL DEFAULT 'local',
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(prompt_id, version_number)
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS versions_prompt_id_idx ON versions(prompt_id)');

  db.run(`
    CREATE TABLE IF NOT EXISTS test_cases (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      input_text TEXT NOT NULL,
      expected_criteria TEXT NOT NULL,
      split TEXT NOT NULL DEFAULT 'dev',
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS test_cases_prompt_split_idx ON test_cases(prompt_id, split)');

  db.run(`
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
      test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
      run_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      actual_output TEXT,
      judge_reason TEXT,
      error_message TEXT,
      exec_model TEXT,
      judge_model TEXT,
      exec_tokens_in INTEGER,
      exec_tokens_out INTEGER,
      judge_tokens_in INTEGER,
      judge_tokens_out INTEGER,
      exec_duration_ms INTEGER,
      judge_duration_ms INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run('CREATE INDEX IF NOT EXISTS attempts_version_case_run_idx ON attempts(version_id, test_case_id, run_number)');

  db.run(`
    CREATE TABLE IF NOT EXISTS human_labels (
      id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL UNIQUE REFERENCES attempts(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS judge_checks (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      judge_model TEXT NOT NULL,
      sample_size INTEGER NOT NULL,
      raw_agreement REAL NOT NULL,
      cohens_kappa REAL NOT NULL,
      order_swap_flip_rate REAL NOT NULL,
      tokens_in INTEGER,
      tokens_out INTEGER,
      duration_ms INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS compare_reports (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      version_a_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
      version_b_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
      split TEXT NOT NULL,
      runs_per_case INTEGER NOT NULL,
      verdict TEXT NOT NULL,
      gap_points REAL NOT NULL,
      ci_low REAL NOT NULL,
      ci_high REAL NOT NULL,
      error_rate_a REAL NOT NULL,
      error_rate_b REAL NOT NULL,
      total_tokens_in INTEGER,
      total_tokens_out INTEGER,
      total_duration_ms INTEGER,
      weak_judge_warning INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS held_out_runs (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      version_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
      compare_report_id TEXT REFERENCES compare_reports(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);

  return migrateLegacyTables(db);
}
