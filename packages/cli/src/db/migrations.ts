/**
 * SQLite schema migrations for the local gfp CLI database.
 *
 * Mirrors the cloud Postgres schema using SQLite-native types.
 * Called on every `gfp init` and on first DB access to ensure tables exist.
 */

import type { Database } from 'sql.js';

export function runMigrations(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS prompts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      current_version_id TEXT,
      cloud_prompt_id TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY,
      prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
      version_number INTEGER NOT NULL,
      content TEXT NOT NULL,
      bundle TEXT,
      commit_message TEXT,
      variables TEXT DEFAULT '[]',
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
      repeat_flip_rate REAL NOT NULL,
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
}
