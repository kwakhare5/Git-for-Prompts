/**
 * gitforprompts init — Initialize a .gitforprompts project directory with SQLite database.
 */

import { join } from 'path';
import { initGfpDir, getDbPath } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';

export async function cmdInit(): Promise<void> {
  const projectDir = initGfpDir();
  const dbPath = getDbPath(projectDir);

  // Create the database + run migrations
  const adapter = await createSqliteAdapter(dbPath, 'write');
  adapter.close();

  console.log('\x1b[32m✓\x1b[0m Initialized gitforprompts project');
  console.log(`  \x1b[90mDatabase: ${dbPath}\x1b[0m`);
  console.log(`  \x1b[90mConfig:   ${join(projectDir, 'config.json')}\x1b[0m`);
  console.log('');
  console.log('\x1b[1mGet started in 3 steps:\x1b[0m');
  console.log('');
  console.log('  \x1b[33m1.\x1b[0m gitforprompts add <name> [content]');
  console.log('     \x1b[90mSave your first prompt locally (e.g. gitforprompts add my-prompt "You are an AI assistant")\x1b[0m');
  console.log('');
  console.log('  \x1b[33m2.\x1b[0m gitforprompts test-add <name> -i <input> -c <criteria>');
  console.log('     \x1b[90mAdd a test case (or bulk import with gitforprompts test-import <name> <file>)\x1b[0m');
  console.log('');
  console.log('  \x1b[33m3.\x1b[0m gitforprompts run <name>');
  console.log('     \x1b[90mRun repeat-N evaluations locally\x1b[0m');
  console.log('');
}
