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
} from 'drizzle-orm/pg-core';
import type {
  AttemptStatus,
  CompareVerdict,
  HumanLabelValue,
  PromptBundle,
  TestSplit,
} from '@gfp/core';

export const prompts = pgTable(
  'prompts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    ownerId: varchar('owner_id', { length: 255 }).notNull(),
    currentVersionId: uuid('current_version_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('prompts_owner_id_idx').on(t.ownerId),
    uniqueIndex('prompts_owner_name_unique').on(t.ownerId, t.name),
  ]
);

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
    bundle: jsonb('bundle').$type<PromptBundle>().notNull(),
    commitMessage: varchar('commit_message', { length: 500 }),
    createdBy: varchar('created_by', { length: 255 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('versions_prompt_id_idx').on(t.promptId),
    uniqueIndex('versions_prompt_version_unique').on(t.promptId, t.versionNumber),
  ]
);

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
    tokensIn: integer('tokens_in'),
    tokensOut: integer('tokens_out'),
    durationMs: integer('duration_ms'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('judge_checks_prompt_id_idx').on(t.promptId)]
);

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
