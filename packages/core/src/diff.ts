import type { PromptBundle } from './bundle.js';

export type FieldDiffType = 'unchanged' | 'modified' | 'added' | 'removed';

export type FieldDiff = {
  field: string;
  type: FieldDiffType;
  before: string | null;
  after: string | null;
};

export type BundleDiff = {
  /** True if any field changed */
  hasChanges: boolean;
  /** Per-field diffs */
  fields: FieldDiff[];
  /** Human-readable summary of what changed */
  summary: string;
};

function serialize(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value, null, 2);
}

function diffField(field: string, before: unknown, after: unknown): FieldDiff {
  const beforeStr = serialize(before);
  const afterStr = serialize(after);

  if (beforeStr === afterStr) {
    return { field, type: 'unchanged', before: beforeStr, after: afterStr };
  }
  if (beforeStr === null) {
    return { field, type: 'added', before: null, after: afterStr };
  }
  if (afterStr === null) {
    return { field, type: 'removed', before: beforeStr, after: null };
  }
  return { field, type: 'modified', before: beforeStr, after: afterStr };
}

/**
 * Compute structural diff between two PromptBundles.
 * Returns per-field comparison for: systemPrompt, userTemplate,
 * modelConfig, and responseFormat.
 */
export function diffBundles(a: PromptBundle, b: PromptBundle): BundleDiff {
  const fields: FieldDiff[] = [
    diffField('systemPrompt', a.systemPrompt, b.systemPrompt),
    diffField('userTemplate', a.userTemplate, b.userTemplate),
    diffField('modelConfig', a.modelConfig, b.modelConfig),
    diffField('responseFormat', a.responseFormat, b.responseFormat),
  ];

  const changed = fields.filter((f) => f.type !== 'unchanged');
  const hasChanges = changed.length > 0;

  const summary = hasChanges
    ? `${changed.length} field(s) changed: ${changed.map((f) => f.field).join(', ')}`
    : 'No changes';

  return { hasChanges, fields, summary };
}
