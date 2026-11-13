/**
 * gitforprompts split — Randomly assign test cases 50/50 into dev and held-out splits once.
 */

import { splitTestCases } from '@gfp/core';
import { getDbPath } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';

export interface SplitOptions {
  seed?: string;
  force?: boolean;
}

function parseSeed(rawSeed?: string): number | undefined {
  if (rawSeed === undefined || rawSeed === '') return undefined;
  const trimmed = rawSeed.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric)) {
    return Math.trunc(numeric);
  }
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export async function cmdSplit(name: string, options: SplitOptions = {}): Promise<void> {
  if (!name) {
    console.error('\x1b[31mError:\x1b[0m Prompt name is required. Usage: gitforprompts split <name>');
    process.exitCode = 1;
    return;
  }

  const dbPath = getDbPath();
  const adapter = await createSqliteAdapter(dbPath, 'write');

  try {
    const prompt = await adapter.getPromptByName(name);
    if (!prompt) {
      console.error(
        `\x1b[31mError:\x1b[0m Prompt "${name}" not found. Run: gitforprompts add ${name} [content]`
      );
      process.exitCode = 1;
      return;
    }

    const testCases = await adapter.listTestCases(prompt.id);
    if (testCases.length === 0) {
      console.error(
        `\x1b[31mError:\x1b[0m No test cases found for "${name}". Add or import test cases first.`
      );
      process.exitCode = 1;
      return;
    }

    let result;
    try {
      result = splitTestCases(testCases, {
        seed: parseSeed(options.seed),
        force: options.force,
      });
    } catch (err) {
      console.error(
        `\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`
      );
      process.exitCode = 1;
      return;
    }

    await adapter.updateTestCaseSplits(result.updates);

    console.log(
      `\x1b[32m✓\x1b[0m Split ${testCases.length} test case(s) for "${name}": ${result.devCount} dev, ${result.heldOutCount} held-out`
    );
    console.log(
      '  \x1b[90mUse --split dev (default) while tuning, and save --split held-out for final confirmation.\x1b[0m'
    );
  } finally {
    adapter.close();
  }
}
