import { existsSync, readFileSync } from 'fs';
import {
  validateBundle,
  extractBundleVariables,
  wrapTextAsBundle,
  type PromptBundle,
} from '@gfp/core';
import { getDbPath } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';

interface AddOptions {
  file?: string;
  content?: string;
  bundle?: string;
  message?: string;
}

export async function cmdAdd(name: string, options: AddOptions): Promise<void> {
  if (!name) {
    console.error('\x1b[31mError:\x1b[0m Prompt name is required. Usage: gitforprompts add <name> [content]');
    process.exitCode = 1;
    return;
  }

  const dbPath = getDbPath();
  const adapter = await createSqliteAdapter(dbPath, 'write');

  try {
    let promptBundle: PromptBundle;

    if (options.bundle) {
      if (!existsSync(options.bundle)) {
        console.error(`\x1b[31mError:\x1b[0m File not found: ${options.bundle}`);
        process.exitCode = 1;
        return;
      }
      const raw = readFileSync(options.bundle, 'utf8');
      promptBundle = validateBundle(JSON.parse(raw));
    } else if (options.file) {
      if (!existsSync(options.file)) {
        console.error(`\x1b[31mError:\x1b[0m File not found: ${options.file}`);
        process.exitCode = 1;
        return;
      }
      promptBundle = wrapTextAsBundle(readFileSync(options.file, 'utf8'));
    } else if (options.content) {
      promptBundle = wrapTextAsBundle(options.content);
    } else {
      console.error('\x1b[31mError:\x1b[0m Provide prompt content: gitforprompts add <name> "your prompt" or use --file / --bundle');
      process.exitCode = 1;
      return;
    }

    const variables = extractBundleVariables(promptBundle);

    let prompt = await adapter.getPromptByName(name);
    if (!prompt) {
      prompt = await adapter.createPrompt({
        name,
        description: null,
        currentVersionId: null,
      });
      console.log(`\x1b[32m✓\x1b[0m Created prompt: ${name}`);
    }

    const latest = await adapter.getLatestVersion(prompt.id);
    const nextVersion = (latest?.versionNumber ?? 0) + 1;

    const version = await adapter.insertVersion({
      promptId: prompt.id,
      versionNumber: nextVersion,
      bundle: promptBundle,
      commitMessage: options.message ?? null,
      createdBy: 'local',
    });

    console.log(`\x1b[32m✓\x1b[0m Saved as v${version.versionNumber}`);
    if (options.message) {
      console.log(`  \x1b[90mMessage: ${options.message}\x1b[0m`);
    }
    if (variables.length > 0) {
      console.log(`  \x1b[90mVariables: ${variables.map(v => `{{${v}}}`).join(', ')}\x1b[0m`);
    }
    console.log(`  \x1b[90mModel: ${promptBundle.modelConfig.provider}/${promptBundle.modelConfig.model}\x1b[0m`);
  } finally {
    adapter.close();
  }
}
