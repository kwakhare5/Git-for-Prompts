/**
 * @gfp/core — public API barrel export.
 *
 * This is the single entry point for all consumers:
 *   - Next.js cloud app (import { PromptBundle, validateBundle } from '@gfp/core')
 *   - CLI (import { extractVariables, diffBundles } from '@gfp/core')
 *
 * Re-exports everything from the internal modules.
 */

// Bundle: types, schemas, validation, factory helpers
export {
  // Zod schemas
  modelConfigSchema,
  toolDefinitionSchema,
  responseFormatSchema,
  promptBundleSchema,
  // Types
  type ModelConfig,
  type ToolDefinition,
  type ResponseFormat,
  type PromptBundle,
  // Validation
  validateBundle,
  safeParseBundleResult,
  // Factory helpers
  createBundleFromLegacy,
  createEmptyBundle,
  extractContentFromBundle,
} from './bundle.js';

// Variables: extraction, interpolation (string-level + bundle-level)
export {
  extractVariables,
  extractBundleVariables,
  interpolateVariables,
  interpolateBundle,
} from './variables.js';

// Storage: adapter interface + shared entity types
export {
  type TestSplit,
  type AttemptStatus,
  type HumanLabelValue,
  type CompareVerdict,
  type Prompt,
  type Version,
  type TestCase,
  type Attempt,
  type HumanLabel,
  type JudgeCheck,
  type CompareReport,
  type HeldOutRun,
  type NewTestCaseInput,
  type NewAttemptInput,
  type NewJudgeCheckInput,
  type NewCompareReportInput,
  type NewHeldOutRunInput,
  type StorageAdapter,
} from './storage.js';

// Diff: structural bundle comparison
export {
  type FieldDiffType,
  type FieldDiff,
  type BundleDiff,
  diffBundles,
  diffVersions,
} from './diff.js';

// AI Config: centralized provider & model defaults
export {
  GROQ_URL,
  OPENROUTER_URL,
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_GROQ_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  OPENROUTER_FALLBACK_EXECUTION_MODELS,
  OPENROUTER_FALLBACK_EVALUATION_MODELS,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_MAX_CONCURRENT_TESTS,
  SUPPORTED_PROVIDERS,
  type SupportedProvider,
  type ModelEndpoint,
  type EvalModelConfig,
  parseProviderName,
  resolveEvalModels,
  assertSameEvalModels,
  modelIdentity,
} from './ai-config.js';

// Eval: provider contract, prompt rendering, judge evaluation, repeat runner
export {
  DEFAULT_RUNS_PER_CASE,
  UNRELIABLE_ERROR_RATE_THRESHOLD,
  type AIResponse,
  type AIExecuteParams,
  type AIProvider,
  type RenderPromptInput,
  type RenderedPrompt,
  renderPromptForCase,
  judgeVerdictSchema,
  type ParsedJudgeVerdict,
  parseJudgeVerdict,
  type BuildJudgePromptParams,
  type JudgePrompt,
  buildJudgePrompt,
  type EvaluateWithJudgeParams,
  type JudgeEvaluationResult,
  evaluateWithJudge,
  evaluateJudgeCalibrationItem,
  type EvalTestCase,
  type RunEvaluationOptions,
  type StatusCounts,
  type AttemptCostSummary,
  type AttemptBackfillGroup,
  type AttemptBackfillPlan,
  type CaseEvalSummary,
  type EvaluationSummary,
  sumNullable,
  summarizeStatusCounts,
  summarizeAttemptCosts,
  planAttemptBackfill,
  executeAttemptBackfill,
  formatCostDuration,
  summarizeAttempts,
  runEvaluation,
} from './eval.js';

export {
  ProviderDailyQuotaError,
  type EvaluationQuota,
  type OpenAICompatibleRole,
  type OpenAICompatibleProviderOptions,
  parseModelFallbackList,
  getOpenRouterCandidateModels,
  createOpenAICompatibleProvider,
} from './provider-client.js';

// Import: JSON & CSV bulk test-case parser
export {
  type ImportFormat,
  type ImportedTestCase,
  parseTestCasesImport,
} from './import.js';

// Stats: bootstrap compare, 50/50 split, Cohen's Kappa & flip rates
export {
  type KappaBand,
  type CaseComparison,
  type CompareVersionsParams,
  type CompareResult,
  type SplitTestCasesOptions,
  type SplitTestCasesResult,
  type JudgeAgreementPair,
  type JudgeAgreementResult,
  type FlipRatePair,
  type FlipRateResult,
  createPrng,
  groupLatestAttemptsByCase,
  selectLatestAttempts,
  compareVersions,
  splitTestCases,
  getKappaBand,
  computeJudgeAgreement,
  computeFlipRate,
} from './stats.js';

// Bisect: binary-search regression isolation & word-level diff
export {
  type WordDiffSegment,
  type FieldWordDiff,
  type BisectStep,
  type BisectOptions,
  type BisectResult,
  diffWords,
  bisectVersions,
} from './bisect.js';
