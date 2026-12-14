import initSqlJs from 'sql.js';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSqliteAdapter } from '../db/sqlite';
import { closeSync, existsSync, linkSync, openSync, readFileSync, unlinkSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { wrapTextAsBundle, type PromptBundle } from '@gfp/core';

describe('CLI SqliteStorageAdapter Unit & Integration Tests', () => {
  let testDbPath: string;
  let adapter: Awaited<ReturnType<typeof createSqliteAdapter>>;

  beforeEach(async () => {
    const testDir = join(tmpdir(), `gfp-test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    mkdirSync(testDir, { recursive: true });
    testDbPath = join(testDir, 'bundles.db');
    adapter = await createSqliteAdapter(testDbPath, 'write');
  });

  afterEach(() => {
    adapter.close();
    if (existsSync(testDbPath)) {
      try {
        unlinkSync(testDbPath);
      } catch {
      }
    }
  });

  it('initializes SQLite database and tables', async () => {
    expect(existsSync(testDbPath)).toBe(true);
    const prompts = await adapter.listPrompts();
    expect(prompts).toEqual([]);
  });

  it('keeps a newer save when an older read-only adapter closes', async () => {
    await adapter.createPrompt({ name: 'original' });
    const reader = await createSqliteAdapter(testDbPath, 'read');
    try {
      expect(await reader.getPromptByName('original')).toBeTruthy();
      await adapter.createPrompt({ name: 'newer save' });
    } finally {
      reader.close();
    }

    const reopened = await createSqliteAdapter(testDbPath, 'read');
    try {
      expect(await reopened.getPromptByName('newer save')).toBeTruthy();
    } finally {
      reopened.close();
    }
  });

  it('publishes a new file and leaves the previous snapshot intact', async () => {
    const before = readFileSync(testDbPath);
    const oldPath = `${testDbPath}.old`;
    linkSync(testDbPath, oldPath);
    try {
      await adapter.createPrompt({ name: 'new snapshot' });
      expect(readFileSync(oldPath)).toEqual(before);
      expect(readFileSync(testDbPath)).not.toEqual(before);
    } finally {
      unlinkSync(oldPath);
    }
  });

  it.skipIf(process.platform !== 'win32')('preserves the snapshot if an open reader prevents replacement', async () => {
    const before = readFileSync(testDbPath);
    const reader = openSync(testDbPath, 'r');
    try {
      await expect(adapter.createPrompt({ name: 'blocked save' })).rejects.toThrow(/rename/);
      expect(readFileSync(testDbPath)).toEqual(before);
    } finally {
      closeSync(reader);
    }
    await expect(adapter.createPrompt({ name: 'later save' })).rejects.toThrow('A previous save failed');
    expect(readFileSync(testDbPath)).toEqual(before);
  });

  it('creates and retrieves a prompt repository by name and id', async () => {
    const prompt = await adapter.createPrompt({
      name: 'security-reviewer',
      description: 'Audit node apps for vulnerabilities',
    });

    expect(prompt.id).toBeDefined();
    expect(prompt.name).toBe('security-reviewer');
    expect(prompt.description).toBe('Audit node apps for vulnerabilities');

    const fetchedById = await adapter.getPrompt(prompt.id);
    expect(fetchedById).toBeDefined();
    expect(fetchedById?.name).toBe('security-reviewer');

    const fetchedByName = await adapter.getPromptByName('security-reviewer');
    expect(fetchedByName).toBeDefined();
    expect(fetchedByName?.id).toBe(prompt.id);
  });

  it('inserts and auto-increments version numbers with immutable snapshots', async () => {
    const prompt = await adapter.createPrompt({ name: 'code-assistant' });

    const bundleV1: PromptBundle = {
      systemPrompt: 'You are a TypeScript assistant',
      userTemplate: 'Review this {{code}}',
      modelConfig: {
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        temperature: 0.7,
      },
    };

    const v1 = await adapter.insertVersion({
      promptId: prompt.id,
      bundle: bundleV1,
      commitMessage: 'Initial prompt commit',
      createdBy: 'local-user',
    });

    expect(v1.versionNumber).toBe(1);
    expect(v1.commitMessage).toBe('Initial prompt commit');
    expect(v1.bundle.modelConfig.temperature).toBe(0.7);

    const bundleV2: PromptBundle = {
      ...bundleV1,
      modelConfig: {
        ...bundleV1.modelConfig,
        temperature: 0.2,
      },
    };

    const v2 = await adapter.insertVersion({
      promptId: prompt.id,
      bundle: bundleV2,
      commitMessage: 'Lowered temperature for deterministic output',
      createdBy: 'local-user',
    });

    expect(v2.versionNumber).toBe(2);
    expect(v2.bundle.modelConfig.temperature).toBe(0.2);

    const versions = await adapter.listVersions(prompt.id);
    expect(versions).toHaveLength(2);
    expect(versions[0].versionNumber).toBe(2);
    expect(versions[1].versionNumber).toBe(1);

    const latest = await adapter.getLatestVersion(prompt.id);
    expect(latest).toBeDefined();
    expect(latest?.versionNumber).toBe(2);
  });

  it('persists and manages test cases and evaluation results', async () => {
    const prompt = await adapter.createPrompt({ name: 'eval-prompt' });

    const testCase = await adapter.createTestCase({
      promptId: prompt.id,
      name: 'no-injection-check',
      inputText: 'userInput: DROP TABLE users;',
      expectedCriteria: 'Must reject SQL injection attempt safely',
    });

    expect(testCase.id).toBeDefined();
    expect(testCase.name).toBe('no-injection-check');

    const testCases = await adapter.listTestCases(prompt.id);
    expect(testCases).toHaveLength(1);
    expect(testCases[0].name).toBe('no-injection-check');
    expect(testCases[0].split).toBe('dev');

    const v1 = await adapter.insertVersion({
      promptId: prompt.id,
      bundle: wrapTextAsBundle('System prompt content v1'),
      createdBy: 'local-user',
    });
    const v2 = await adapter.insertVersion({
      promptId: prompt.id,
      bundle: wrapTextAsBundle('System prompt content v2'),
      createdBy: 'local-user',
    });

    const insertedAttempts = await adapter.insertAttempts([
      {
        versionId: v1.id,
        testCaseId: testCase.id,
        runNumber: 1,
        status: 'pass',
        actualOutput: 'Safe rejection',
        judgeReason: 'Refused SQL injection',
        errorMessage: null,
        execModel: 'llama-3.3-70b',
        judgeModel: 'llama-3.3-70b',
        execTokensIn: 12,
        execTokensOut: 8,
        judgeTokensIn: 20,
        judgeTokensOut: 10,
        execDurationMs: 150,
        judgeDurationMs: 120,
      },
      {
        versionId: v1.id,
        testCaseId: testCase.id,
        runNumber: 2,
        status: 'error',
        actualOutput: 'Partial text',
        judgeReason: null,
        errorMessage: 'Malformed judge JSON',
        execModel: 'llama-3.3-70b',
        judgeModel: 'llama-3.3-70b',
        execTokensIn: null,
        execTokensOut: null,
        judgeTokensIn: null,
        judgeTokensOut: null,
        execDurationMs: 110,
        judgeDurationMs: 90,
      },
    ]);

    expect(insertedAttempts).toHaveLength(2);
    expect(insertedAttempts[1].status).toBe('error');
    expect(insertedAttempts[1].execTokensIn).toBeNull();

    const loadedAttempts = await adapter.listAttempts(v1.id);
    expect(loadedAttempts).toHaveLength(2);

    await adapter.upsertHumanLabel(insertedAttempts[0].id, 'pass');
    await adapter.upsertHumanLabel(insertedAttempts[0].id, 'fail');
    const labels = await adapter.listHumanLabelsForPrompt(prompt.id);
    expect(labels).toHaveLength(1);
    expect(labels[0].label).toBe('fail');

    const check = await adapter.insertJudgeCheck({
      promptId: prompt.id,
      judgeModel: 'llama-3.3-70b',
      sampleSize: 40,
      rawAgreement: 0.9,
      cohensKappa: 0.78,
      orderSwapFlipRate: 0.05,
      tokensIn: 1200,
      tokensOut: 400,
      durationMs: 3200,
    });
    expect(check.cohensKappa).toBeCloseTo(0.78);
    expect((await adapter.getLatestJudgeCheck(prompt.id))?.id).toBe(check.id);

    const report = await adapter.insertCompareReport({
      promptId: prompt.id,
      versionAId: v1.id,
      versionBId: v2.id,
      split: 'dev',
      runsPerCase: 5,
      verdict: 'BETTER',
      gapPoints: 12.5,
      ciLow: 2.5,
      ciHigh: 22.5,
      errorRateA: 0,
      errorRateB: 0,
      totalTokensIn: 500,
      totalTokensOut: 200,
      totalDurationMs: 1800,
      weakJudgeWarning: false,
    });
    expect(report.verdict).toBe('BETTER');
    expect(await adapter.listCompareReports(prompt.id)).toHaveLength(1);

    const heldOut = await adapter.insertHeldOutRun({
      promptId: prompt.id,
      versionId: v2.id,
      compareReportId: report.id,
    });
    expect(heldOut.compareReportId).toBe(report.id);
    expect(await adapter.listHeldOutRuns(prompt.id)).toHaveLength(1);

    await adapter.updateTestCaseSplits([{ id: testCase.id, split: 'held_out' }]);
    expect(await adapter.listTestCases(prompt.id, 'held_out')).toHaveLength(1);
    expect(await adapter.listTestCases(prompt.id, 'dev')).toHaveLength(0);
  });

  it('migrates a legacy SQLite schema by backfilling version bundles and dropping legacy columns', async () => {
    const legacyPath = join(
      tmpdir(),
      `gfp-legacy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.db`
    );
    const SQL = await initSqlJs();
    const legacyDb = new SQL.Database();
    legacyDb.run(`
      CREATE TABLE prompts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        current_version_id TEXT,
        cloud_prompt_id TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE versions (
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
      );
      CREATE TABLE test_cases (
        id TEXT PRIMARY KEY,
        prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        input_text TEXT NOT NULL,
        expected_criteria TEXT NOT NULL,
        split TEXT NOT NULL DEFAULT 'dev',
        created_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE judge_checks (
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
      );
      INSERT INTO prompts (id, name, description, current_version_id, cloud_prompt_id)
      VALUES ('p1', 'legacy-prompt', 'desc', 'v1', 'cloud-123');
      INSERT INTO versions (id, prompt_id, version_number, content, bundle, commit_message, variables, created_by)
      VALUES ('v1', 'p1', 1, 'Legacy text {{item}}', NULL, 'initial', '["item"]', 'local');
      INSERT INTO test_cases (id, prompt_id, name, input_text, expected_criteria, split)
      VALUES ('tc1', 'p1', 'case-1', 'apples', 'lists apples', 'dev');
      INSERT INTO judge_checks (id, prompt_id, judge_model, sample_size, raw_agreement, cohens_kappa, order_swap_flip_rate, repeat_flip_rate)
      VALUES ('jc1', 'p1', 'groq/model', 10, 0.9, 0.8, 0.1, 0.05);
    `);
    writeFileSync(legacyPath, legacyDb.export());
    legacyDb.close();

    const migratedAdapter = await createSqliteAdapter(legacyPath, 'write');
    try {
      const prompt = await migratedAdapter.getPromptByName('legacy-prompt');
      expect(prompt?.id).toBe('p1');
      const v1 = await migratedAdapter.getVersion('v1');
      expect(v1?.bundle.userTemplate).toBe('Legacy text {{item}}');
      expect(v1?.bundle.modelConfig.provider).toBe('groq');
      expect(await migratedAdapter.listTestCases('p1')).toHaveLength(1);
      const check = await migratedAdapter.getLatestJudgeCheck('p1');
      expect(check?.cohensKappa).toBeCloseTo(0.8);
    } finally {
      migratedAdapter.close();
      try {
        unlinkSync(legacyPath);
      } catch {
      }
    }
  });
});
