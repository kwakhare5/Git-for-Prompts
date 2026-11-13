/**
 * gitforprompts label — Interactive terminal review to label saved model outputs (p/f/s/q).
 */

import { createInterface } from 'readline';
import type { Attempt, TestCase } from '@gfp/core';
import { getDbPath } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';
import { parseVersionFlag } from './run.js';

export interface LabelOptions {
  promptLine?: (question: string) => Promise<string>;
}

export async function cmdLabel(
  name: string,
  versionStr?: string,
  options: LabelOptions = {}
): Promise<void> {
  if (!name) {
    console.error('\x1b[31mError:\x1b[0m Prompt name is required. Usage: gitforprompts label <name> [version]');
    process.exitCode = 1;
    return;
  }

  let targetVersionNum: number | undefined;
  if (versionStr !== undefined) {
    const parsed = parseVersionFlag(versionStr);
    if (parsed === null) {
      console.error('\x1b[31mError:\x1b[0m Version must be a positive integer (e.g., 1 or v1).');
      process.exitCode = 1;
      return;
    }
    targetVersionNum = parsed;
  }

  const dbPath = getDbPath();
  const adapter = await createSqliteAdapter(dbPath, 'write');

  const rl = options.promptLine
    ? null
    : createInterface({ input: process.stdin, output: process.stdout });
  const ask =
    options.promptLine ??
    ((question: string) =>
      new Promise<string>((resolve) => {
        rl!.question(question, resolve);
      }));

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
    const testCaseMap = new Map<string, TestCase>(testCases.map((tc) => [tc.id, tc]));

    let attempts: Attempt[] = [];
    if (targetVersionNum !== undefined) {
      const version = await adapter.getVersionByNumber(prompt.id, targetVersionNum);
      if (!version) {
        console.error(
          `\x1b[31mError:\x1b[0m Version v${targetVersionNum} not found for "${name}".`
        );
        process.exitCode = 1;
        return;
      }
      attempts = await adapter.listAttempts(version.id);
    } else {
      const versions = await adapter.listVersions(prompt.id);
      for (const version of versions) {
        const versionAttempts = await adapter.listAttempts(version.id);
        attempts.push(...versionAttempts);
      }
    }

    const reviewable = attempts
      .filter((attempt) => attempt.status !== 'error' && attempt.actualOutput !== null)
      .sort((a, b) => {
        const nameA = testCaseMap.get(a.testCaseId)?.name ?? a.testCaseId;
        const nameB = testCaseMap.get(b.testCaseId)?.name ?? b.testCaseId;
        const nameCmp = nameA.localeCompare(nameB);
        if (nameCmp !== 0) return nameCmp;
        if (a.runNumber !== b.runNumber) return a.runNumber - b.runNumber;
        return a.id.localeCompare(b.id);
      });
    if (reviewable.length === 0) {
      console.log(`No non-error attempts found to label for "${name}". Run \`gitforprompts run ${name}\` first.`);
      return;
    }

    const existingLabels = await adapter.listHumanLabelsForPrompt(prompt.id);
    const labeledIds = new Set(existingLabels.map((entry) => entry.attemptId));
    const unlabeled = reviewable.filter((attempt) => !labeledIds.has(attempt.id));

    let labeledCount = reviewable.length - unlabeled.length;
    const totalCount = reviewable.length;

    if (unlabeled.length === 0) {
      console.log(
        `\x1b[32m✓\x1b[0m All ${totalCount} non-error attempt(s) for "${name}" are already labeled (${labeledCount} / ${totalCount}).`
      );
      return;
    }

    console.log(
      `\x1b[1m${name}\x1b[0m — Labeling saved outputs (${labeledCount} / ${totalCount} already labeled, ${unlabeled.length} remaining)\n`
    );

    let savedThisSession = 0;

    outer: for (const attempt of unlabeled) {
      const tc = testCaseMap.get(attempt.testCaseId);
      const caseName = tc?.name ?? attempt.testCaseId;

      console.log(
        `\x1b[36m[${labeledCount} / ${totalCount} labeled]\x1b[0m ${caseName} (run #${attempt.runNumber})`
      );
      console.log(`  Input:    ${tc?.inputText ?? '(missing test case)'}`);
      console.log(`  Criteria: ${tc?.expectedCriteria ?? '(missing criteria)'}`);
      console.log(`  Output:   ${attempt.actualOutput ?? ''}`);

      while (true) {
        const answer = (await ask('Label [p=pass, f=fail, s=skip, q=quit]: ')).trim().toLowerCase();
        if (answer === 'p' || answer === 'pass') {
          await adapter.upsertHumanLabel(attempt.id, 'pass');
          labeledCount += 1;
          savedThisSession += 1;
          console.log(`  \x1b[32m✓ Saved: pass (${labeledCount} / ${totalCount})\x1b[0m\n`);
          break;
        }
        if (answer === 'f' || answer === 'fail') {
          await adapter.upsertHumanLabel(attempt.id, 'fail');
          labeledCount += 1;
          savedThisSession += 1;
          console.log(`  \x1b[31m✓ Saved: fail (${labeledCount} / ${totalCount})\x1b[0m\n`);
          break;
        }
        if (answer === 's' || answer === 'skip') {
          console.log('  \x1b[90mSkipped\x1b[0m\n');
          break;
        }
        if (answer === 'q' || answer === 'quit') {
          console.log(
            `\nPaused labeling (${savedThisSession} saved this session, ${labeledCount} / ${totalCount} labeled). Run \`gitforprompts label ${name}\` to resume.`
          );
          break outer;
        }
        console.log('  Invalid input. Enter p (pass), f (fail), s (skip), or q (quit).');
      }
    }

    if (labeledCount === totalCount) {
      console.log(
        `\x1b[32m✓\x1b[0m Finished labeling (${savedThisSession} saved this session, ${labeledCount} / ${totalCount} labeled).`
      );
    }
  } finally {
    rl?.close();
    adapter.close();
  }
}
