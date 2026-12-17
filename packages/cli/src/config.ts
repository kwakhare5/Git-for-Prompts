import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

export interface GfpConfig {
  defaultProvider?: string;
  defaultModel?: string;
  defaultJudgeProvider?: string;
  defaultJudgeModel?: string;
}

const GITFORPROMPTS_DIR = '.gitforprompts';
const CONFIG_FILE = 'config.json';
const DB_FILE = 'bundles.db';

function findProjectRoot(startDir: string = process.cwd()): string | null {
  let dir = startDir;
  while (true) {
    const candidate = join(dir, GITFORPROMPTS_DIR);
    if (existsSync(candidate)) return candidate;
    const parent = join(dir, '..');
    if (parent === dir) return null;
    dir = parent;
  }
}

function requireGfpDir(): string {
  const found = findProjectRoot();
  if (!found) {
    console.error('\x1b[31mError:\x1b[0m Not a gitforprompts project. Run: gitforprompts init');
    process.exit(1);
  }
  return found;
}

export function getDbPath(projectDir?: string): string {
  const dir = projectDir ?? requireGfpDir();
  return join(dir, DB_FILE);
}

function getConfigPath(projectDir?: string): string {
  const dir = projectDir ?? requireGfpDir();
  return join(dir, CONFIG_FILE);
}

export function initGfpDir(targetDir: string = process.cwd()): string {
  const projectDir = join(targetDir, GITFORPROMPTS_DIR);

  if (!existsSync(projectDir)) {
    mkdirSync(projectDir, { recursive: true });
  }

  const configPath = join(projectDir, CONFIG_FILE);
  if (!existsSync(configPath)) {
    const defaultConfig: GfpConfig = {};
    writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2), { mode: 0o600 });
  }

  return projectDir;
}

export function loadConfig(gfpDir?: string): GfpConfig {
  const configPath = getConfigPath(gfpDir);
  if (!existsSync(configPath)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(configPath, 'utf8')) as GfpConfig;
  } catch {
    return {};
  }
}
