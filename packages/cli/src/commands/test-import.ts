/**
 * gitforprompts test-import — Bulk import test cases from JSON or CSV into local SQLite.
 */

import { existsSync, readFileSync } from 'fs';
import { parseTestCasesImport, type ImportFormat } from '@gfp/core';
import { getDbPath } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';

export interface TestImportOptions {
  format?: ImportFormat;
}

export async function cmdTestImport(
  name: string,
  filePath: string,
  options: TestImportOptions = {}
): Promise<void> {
  if (!name || !filePath) {
    console.error(
      '\x1b[31mError:\x1b[0m Usage: gitforprompts test-import <name> <file.json|csv>'
    );
    process.exitCode = 1;
    return;
  }

  if (options.format !== undefined && options.format !== 'json' && options.format !== 'csv') {
    console.error(
      `\x1b[31mError:\x1b[0m Unsupported format "${String(options.format)}". Use "json" or "csv".`
    );
    process.exitCode = 1;
    return;
  }

  if (!existsSync(filePath)) {
    console.error(`\x1b[31mError:\x1b[0m File not found: ${filePath}`);
    process.exitCode = 1;
    return;
  }

  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch (err) {
    console.error(
      `\x1b[31mError:\x1b[0m Failed to read "${filePath}": ${err instanceof Error ? err.message : String(err)}`
    );
    process.exitCode = 1;
    return;
  }

  let imported;
  try {
    imported = parseTestCasesImport(raw, options.format);
  } catch (err) {
    console.error(
      `\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`
    );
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

    const created = await adapter.bulkCreateTestCases(
      imported.map((tc) => ({
        promptId: prompt.id,
        name: tc.name,
        inputText: tc.inputText,
        expectedCriteria: tc.expectedCriteria,
        split: 'dev',
      }))
    );

    console.log(
      `\x1b[32m✓\x1b[0m Imported ${created.length} test case(s) into "${name}" (split: dev)`
    );
    console.log(
      '  \x1b[90mNote: newly imported cases default to the dev split so held-out stays frozen.\x1b[0m'
    );
  } finally {
    adapter.close();
  }
}
