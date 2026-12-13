# @gfp/core

The framework-agnostic core domain engine for **Git for Prompts**. Pure TypeScript, zero framework dependencies, with Zod runtime validation.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

---

## Capabilities

- **Bundle Validation**: Validates structured prompt snapshots (system prompts, user templates with `{{variable}}` placeholders, model hyperparameters, tools, and response format schemas).
- **Structural Diff Engine**: Semantic diffing (`diffBundles`, `diffVersions`) and word-level diffs (`diffWords`) across prompt text, model configs, tools, and response schemas.
- **Variable Engine**: Extracts template variables (`extractVariables`, `extractBundleVariables`) and interpolates runtime values (`interpolateVariables`, `interpolateBundle`) with `Object.hasOwn` prototype guards.
- **Repeat-N Eval Engine**: Executes repeat evaluation attempts (`runEvaluation`, `planAttemptBackfill`, `summarizeAttempts`), counts errors honestly (`UNRELIABLE` above 10% errors), and supports OpenAI-compatible providers (`createOpenAICompatibleProvider`).
- **Statistics & Regression Bisect**: Runs seeded dev/held-out splitting (`splitTestCases`), bootstrap version comparisons (`compareVersions`), Cohen's Kappa + judge flip checks (`computeJudgeAgreement`, `computeFlipRate`), and binary-search regression bisect (`bisectVersions`).
- **Bulk Test Case Importer**: Parses JSON and CSV test suites (`parseTestCasesImport`).
- **Storage Adapter Contract**: Defines the `StorageAdapter` interface implemented by local SQLite (`gitforprompts` CLI) and PostgreSQL (`DbStorageAdapter`).

---

## Workspace setup

```bash
pnpm install
pnpm --filter @gfp/core build
```

---

## Core API

### 1. Bundle Validation & Schema

```typescript
import { validateBundle, promptBundleSchema, type PromptBundle } from '@gfp/core';

const rawInput = {
  systemPrompt: "You are a concise code reviewer.",
  userTemplate: "Review this diff: {{diff}}",
  modelConfig: {
    provider: "groq",
    model: "openai/gpt-oss-20b",
    temperature: 0.2,
    maxTokens: 2048,
  },
};

const bundle: PromptBundle = validateBundle(rawInput);
```

### 2. Variable Extraction & Interpolation

```typescript
import { extractBundleVariables, interpolateBundle } from '@gfp/core';

// Extract all {{variable}} placeholders
const variables = extractBundleVariables(bundle);
// => ["diff"]

// Render template with runtime values
const rendered = interpolateBundle(bundle, { diff: "const x = 1;" });
console.log(rendered.userTemplate);
// => "Review this diff: const x = 1;"
```

### 3. Structural Diffing

```typescript
import { diffBundles } from '@gfp/core';

const bundleV2 = { ...bundle, userTemplate: "Review this change: {{diff}}" };
const diff = diffBundles(bundle, bundleV2);
console.log(diff.hasChanges);
console.log(diff.fields);
console.log(diff.summary);
```

### 4. Running Repeat Evaluations & Statistics

```typescript
import { runEvaluation, type AIProvider, type EvalTestCase } from '@gfp/core';

// Supply providers and saved cases from your application.
declare const execProvider: AIProvider;
declare const judgeProvider: AIProvider;
declare const testCases: EvalTestCase[];
declare const versionId: string;

const summary = await runEvaluation({
  bundle,
  versionId,
  testCases,
  execProvider,
  judgeProvider,
  runsPerCase: 5,
});
```

---

## License

MIT © Karan Wakhare
