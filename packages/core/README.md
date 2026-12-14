# @gfp/core

The core evaluation and versioning library for Git for Prompts. It runs in pure TypeScript with Zod validation and zero database or framework dependencies.

## Capabilities

- Bundle validation parses structured prompt snapshots (`systemPrompt`, `userTemplate`, `modelConfig`, and `responseFormat`) and wraps plain text into bundles with `wrapTextAsBundle`.
- Structural diffing compares bundles field by field with `diffBundles`, and `diffWords` produces word-level text diffs.
- Variable extraction (`extractVariables`, `extractBundleVariables`) and interpolation (`interpolateVariables`, `interpolateBundle`) read `{{variable}}` placeholders using `Object.hasOwn` checks.
- Evaluation execution plans missing repeat attempts with `planAttemptBackfill`, runs execution and judge models with `executeAttemptBackfill`, records provider or parse failures as `error`, and sums token counts and duration with `summarizeAttempts`.
- Statistical checks split test suites with `splitTestCases`, compare versions with 2,000 paired bootstrap resamples (`compareVersions`), measure judge agreement and order-swap flips (`computeJudgeAgreement`, `computeFlipRate`), and search version history with `bisectVersions`.
- Bulk test import parses JSON and CSV files with `parseTestCasesImport`.

## Workspace setup

```bash
pnpm install
pnpm --filter @gfp/core build
```

## Core API

### Bundle validation

```typescript
import { validateBundle, type PromptBundle } from '@gfp/core';

const bundle: PromptBundle = validateBundle({
  systemPrompt: 'You are a concise code reviewer.',
  userTemplate: 'Review this diff: {{diff}}',
  modelConfig: {
    provider: 'groq',
    model: 'openai/gpt-oss-20b',
    temperature: 0.2,
    maxTokens: 2048,
  },
});
```

### Variable extraction and interpolation

```typescript
import { extractBundleVariables, interpolateBundle } from '@gfp/core';

const variables = extractBundleVariables(bundle);
const rendered = interpolateBundle(bundle, { diff: 'const x = 1;' });
console.log(rendered.userTemplate);
```

### Structural diffing

```typescript
import { diffBundles } from '@gfp/core';

const nextBundle = { ...bundle, userTemplate: 'Review this change: {{diff}}' };
const diff = diffBundles(bundle, nextBundle);
console.log(diff.hasChanges, diff.summary);
```

### Repeat evaluations

```typescript
import {
  executeAttemptBackfill,
  planAttemptBackfill,
  type AIProvider,
  type Attempt,
  type EvalTestCase,
} from '@gfp/core';

declare const execProvider: AIProvider;
declare const judgeProvider: AIProvider;
declare const testCases: EvalTestCase[];
declare const existingAttempts: Attempt[];
declare const versionId: string;

const plan = planAttemptBackfill({
  testCases,
  existingAttempts,
  runsPerCase: 5,
});

const attempts = await executeAttemptBackfill({
  versionId,
  bundle,
  plan,
  execProvider,
  judgeProvider,
});
```

## License

MIT © Karan Wakhare
