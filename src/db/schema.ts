import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type {
  AttemptStatus,
  CompareVerdict,
  HumanLabelValue,
  PromptBundle,
  TestSplit,
} from '@gfp/core';

// ─────────────────────────────────────────────────────────────────────────────
// prompts — top-level entity, metadata only. Content lives in versions.
// ─────────────────────────────────────────────────────────────────────────────
export const prompts = pgTable(
  'prompts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    ownerId: varchar('owner_id', { length: 255 }).notNull(), // Clerk userId
    isPublic: boolean('is_public').default(false).notNull(),
    currentVersionId: uuid('current_version_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('prompts_owner_id_idx').on(t.ownerId),
    index('prompts_is_public_idx').on(t.isPublic),
    uniqueIndex('prompts_owner_name_unique').on(t.ownerId, t.name),
  ]
);

// ─────────────────────────────────────────────────────────────────────────────
// versions — immutable. Every save = new row. Never edit an existing version.
// ─────────────────────────────────────────────────────────────────────────────
export const evaluationLeases = pgTable('evaluation_leases', {
  promptId: uuid('prompt_id').primaryKey().references(() => prompts.id, { onDelete: 'cascade' }),
  token: uuid('token').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

export const versions = pgTable(
  'versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    versionNumber: integer('version_number').notNull(),
    content: text('content').notNull(),
    bundle: jsonb('bundle').$type<PromptBundle>(),
    commitMessage: varchar('commit_message', { length: 500 }),
    createdBy: varchar('created_by', { length: 255 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    variables: text('variables').array().default([]).notNull(),
  },
  (t) => [
    index('versions_prompt_id_idx').on(t.promptId),
    uniqueIndex('versions_prompt_version_unique').on(t.promptId, t.versionNumber),
  ]
);

export const promptsCurrentVersionFk = foreignKey({
  columns: [prompts.currentVersionId],
  foreignColumns: [versions.id],
  name: 'prompts_current_version_id_fk',
}).onDelete('set null');

// ─────────────────────────────────────────────────────────────────────────────
// test_cases — what a prompt must do, split into dev or held_out.
// ─────────────────────────────────────────────────────────────────────────────
export const testCases = pgTable(
  'test_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    inputText: text('input_text').notNull(),
    expectedCriteria: text('expected_criteria').notNull(),
    split: varchar('split', { length: 16 }).$type<TestSplit>().default('dev').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('test_cases_prompt_id_idx').on(t.promptId),
    index('test_cases_prompt_split_idx').on(t.promptId, t.split),
  ]
);

// ─────────────────────────────────────────────────────────────────────────────
// attempts — append-only repeat evaluation attempts (pass | fail | error).
// ─────────────────────────────────────────────────────────────────────────────
export const attempts = pgTable(
  'attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    versionId: uuid('version_id')
      .notNull()
      .references(() => versions.id, { onDelete: 'cascade' }),
    testCaseId: uuid('test_case_id')
      .notNull()
      .references(() => testCases.id, { onDelete: 'cascade' }),
    runNumber: integer('run_number').notNull(),
    status: varchar('status', { length: 16 }).$type<AttemptStatus>().notNull(),
    actualOutput: text('actual_output'),
    judgeReason: text('judge_reason'),
    errorMessage: text('error_message'),
    execModel: varchar('exec_model', { length: 255 }),
    judgeModel: varchar('judge_model', { length: 255 }),
    execTokensIn: integer('exec_tokens_in'),
    execTokensOut: integer('exec_tokens_out'),
    judgeTokensIn: integer('judge_tokens_in'),
    judgeTokensOut: integer('judge_tokens_out'),
    execDurationMs: integer('exec_duration_ms'),
    judgeDurationMs: integer('judge_duration_ms'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('attempts_version_case_run_idx').on(t.versionId, t.testCaseId, t.runNumber),
    index('attempts_version_created_idx').on(t.versionId, t.createdAt),
  ]
);

// ─────────────────────────────────────────────────────────────────────────────
// human_labels — human pass/fail labels attached to saved attempts for F3.
// ─────────────────────────────────────────────────────────────────────────────
export const humanLabels = pgTable(
  'human_labels',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    attemptId: uuid('attempt_id')
      .notNull()
      .references(() => attempts.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 16 }).$type<HumanLabelValue>().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('human_labels_attempt_unique').on(t.attemptId)]
);

// ─────────────────────────────────────────────────────────────────────────────
// judge_checks — F3 calibration reports (agreement, Kappa, flip rates).
// ─────────────────────────────────────────────────────────────────────────────
export const judgeChecks = pgTable(
  'judge_checks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    judgeModel: varchar('judge_model', { length: 255 }).notNull(),
    sampleSize: integer('sample_size').notNull(),
    rawAgreement: doublePrecision('raw_agreement').notNull(),
    cohensKappa: doublePrecision('cohens_kappa').notNull(),
    orderSwapFlipRate: doublePrecision('order_swap_flip_rate').notNull(),
    repeatFlipRate: doublePrecision('repeat_flip_rate').notNull(),
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    durationMs: integer('duration_ms'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('judge_checks_prompt_id_idx').on(t.promptId)]
);

// ─────────────────────────────────────────────────────────────────────────────
// compare_reports — F2 bootstrap comparisons between two versions.
// ─────────────────────────────────────────────────────────────────────────────
export const compareReports = pgTable(
  'compare_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    versionAId: uuid('version_a_id')
      .notNull()
      .references(() => versions.id, { onDelete: 'cascade' }),
    versionBId: uuid('version_b_id')
      .notNull()
      .references(() => versions.id, { onDelete: 'cascade' }),
    split: varchar('split', { length: 16 }).$type<TestSplit>().notNull(),
    runsPerCase: integer('runs_per_case').notNull(),
    verdict: varchar('verdict', { length: 20 }).$type<CompareVerdict>().notNull(),
    gapPoints: doublePrecision('gap_points').notNull(),
    ciLow: doublePrecision('ci_low').notNull(),
    ciHigh: doublePrecision('ci_high').notNull(),
    errorRateA: doublePrecision('error_rate_a').notNull(),
    errorRateB: doublePrecision('error_rate_b').notNull(),
    totalTokensIn: integer('total_tokens_in'),
    totalTokensOut: integer('total_tokens_out'),
    totalDurationMs: integer('total_duration_ms'),
    weakJudgeWarning: boolean('weak_judge_warning').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('compare_reports_prompt_id_idx').on(t.promptId)]
);

// ─────────────────────────────────────────────────────────────────────────────
// held_out_runs — F5 audit log of held-out evaluations to prevent silent peeking.
// ─────────────────────────────────────────────────────────────────────────────
export const heldOutRuns = pgTable(
  'held_out_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    promptId: uuid('prompt_id')
      .notNull()
      .references(() => prompts.id, { onDelete: 'cascade' }),
    versionId: uuid('version_id')
      .notNull()
      .references(() => versions.id, { onDelete: 'cascade' }),
    compareReportId: uuid('compare_report_id').references(() => compareReports.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('held_out_runs_prompt_id_idx').on(t.promptId)]
);

// ─────────────────────────────────────────────────────────────────────────────
// api_keys — for the public API. Never store plaintext keys.
// ─────────────────────────────────────────────────────────────────────────────
export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: varchar('owner_id', { length: 255 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    keyHash: varchar('key_hash', { length: 255 }).default('sha256_only').notNull(),
    keyLookupHash: varchar('key_lookup_hash', { length: 64 }).notNull(),
    keyPrefix: varchar('key_prefix', { length: 10 }).notNull(),
    scopes: text('scopes').array().default(['prompts:read', 'prompts:write', 'versions:write']).notNull(),
    revokedAt: timestamp('revoked_at'),
    expiresAt: timestamp('expires_at'),
    lastUsedAt: timestamp('last_used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('api_keys_owner_id_idx').on(t.ownerId),
    uniqueIndex('api_keys_lookup_hash_idx').on(t.keyLookupHash),
  ]
);

// ─────────────────────────────────────────────────────────────────────────────
// Relations — Drizzle relational query support
// ─────────────────────────────────────────────────────────────────────────────
export const promptsRelations = relations(prompts, ({ many }) => ({
  versions: many(versions),
  testCases: many(testCases),
  judgeChecks: many(judgeChecks),
  compareReports: many(compareReports),
  heldOutRuns: many(heldOutRuns),
}));

export const versionsRelations = relations(versions, ({ one, many }) => ({
  prompt: one(prompts, { fields: [versions.promptId], references: [prompts.id] }),
  attempts: many(attempts),
}));

export const testCasesRelations = relations(testCases, ({ one, many }) => ({
  prompt: one(prompts, { fields: [testCases.promptId], references: [prompts.id] }),
  attempts: many(attempts),
}));

export const attemptsRelations = relations(attempts, ({ one }) => ({
  version: one(versions, { fields: [attempts.versionId], references: [versions.id] }),
  testCase: one(testCases, { fields: [attempts.testCaseId], references: [testCases.id] }),
  humanLabel: one(humanLabels, { fields: [attempts.id], references: [humanLabels.attemptId] }),
}));

export const humanLabelsRelations = relations(humanLabels, ({ one }) => ({
  attempt: one(attempts, { fields: [humanLabels.attemptId], references: [attempts.id] }),
}));

export const judgeChecksRelations = relations(judgeChecks, ({ one }) => ({
  prompt: one(prompts, { fields: [judgeChecks.promptId], references: [prompts.id] }),
}));

export const compareReportsRelations = relations(compareReports, ({ one }) => ({
  prompt: one(prompts, { fields: [compareReports.promptId], references: [prompts.id] }),
  versionA: one(versions, { fields: [compareReports.versionAId], references: [versions.id] }),
  versionB: one(versions, { fields: [compareReports.versionBId], references: [versions.id] }),
}));

export const heldOutRunsRelations = relations(heldOutRuns, ({ one }) => ({
  prompt: one(prompts, { fields: [heldOutRuns.promptId], references: [prompts.id] }),
  version: one(versions, { fields: [heldOutRuns.versionId], references: [versions.id] }),
  compareReport: one(compareReports, {
    fields: [heldOutRuns.compareReportId],
    references: [compareReports.id],
  }),
}));
