#!/usr/bin/env node
/**
 * Run the full local verification sequence for Git for Prompts and print a
 * report of exactly what ran: command, exit code, duration, test counts, skips.
 *
 * Usage: node .agents/skills/full-verify/scripts/verify.mjs
 *
 * Safety:
 * - Refuses to start if DATABASE_URL or TEST_DATABASE_URL points at a non-local
 *   host or at Neon. This repo's .env.local contains a hosted Neon URL; tests
 *   and servers must use the local PostgreSQL instance only.
 * - Stops at the first failing step and marks the remaining steps as skipped.
 * - Prints only the tail of a failing step's output. Never prints E2E credentials.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

function assertLocalDatabaseEnv() {
  for (const key of ['DATABASE_URL', 'TEST_DATABASE_URL']) {
    const value = process.env[key];
    if (!value) continue;
    let host;
    try {
      host = new URL(value).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    } catch {
      fail(`${key} is not a valid URL. Refusing to run. Unset it or use local PostgreSQL.`);
    }
    if (host === 'neon.tech' || host.endsWith('.neon.tech')) {
      fail(`${key} points at hosted Neon ("${host}"). Tests and servers must use local PostgreSQL. Refusing to run.`);
    }
    if (!LOCAL_HOSTS.includes(host)) {
      fail(`${key} points at non-local host "${host}". Refusing to run.`);
    }
  }
}

function fail(message) {
  console.error(`[full-verify] ${message}`);
  process.exit(1);
}

const STEPS = [
  {
    command: 'pnpm test',
    count: (out) => matchLine(out, /^\s*Tests\s+.+$/m),
  },
  {
    command: 'pnpm lint',
    count: () => null,
  },
  {
    command: 'pnpm exec tsc --noEmit',
    count: () => null,
  },
  {
    command: 'pnpm build',
    count: () => null,
  },
  {
    // --reporter=list so the summary line is printed to the console.
    command: 'pnpm exec playwright test --config playwright.prod.config.ts --reporter=list',
    count: (out) => {
      const parts = ['passed', 'failed', 'skipped', 'flaky']
        .map((word) => {
          const m = out.match(new RegExp(`(\\d+)\\s+${word}`));
          return m ? `${m[1]} ${word}` : null;
        })
        .filter(Boolean);
      return parts.length ? parts.join(' / ') : null;
    },
  },
];

function matchLine(output, pattern) {
  const m = output.match(pattern);
  return m ? m[0].trim() : null;
}

function tail(output, lines = 30) {
  const all = output.trimEnd().split(/\r?\n/);
  return all.slice(-lines).join('\n');
}

function runStep(step) {
  const startedAt = Date.now();
  const result = spawnSync(step.command, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return {
    command: step.command,
    exitCode: result.status,
    durationMs: Date.now() - startedAt,
    count: step.count(output),
    output,
  };
}

function main() {
  assertLocalDatabaseEnv();

  const results = [];
  let failedAt = -1;

  for (let i = 0; i < STEPS.length; i += 1) {
    const step = STEPS[i];
    console.log(`[full-verify] running ${i + 1}/${STEPS.length}: ${step.command}`);
    const result = runStep(step);
    results.push(result);
    if (result.exitCode !== 0) {
      failedAt = i;
      console.error(`[full-verify] step failed (exit ${result.exitCode}): ${step.command}`);
      console.error(`[full-verify] last 30 lines of output:\n${tail(result.output)}`);
      break;
    }
  }

  const pad = Math.max(...STEPS.map((s) => s.command.length));
  console.log('\n== Verification report ==');
  for (let i = 0; i < STEPS.length; i += 1) {
    const done = results[i];
    if (!done) {
      console.log(`${i + 1}. ${STEPS[i].command.padEnd(pad)}  SKIPPED (earlier step failed)`);
      continue;
    }
    const seconds = (done.durationMs / 1000).toFixed(1);
    const count = done.count ? `  ${done.count}` : '';
    console.log(
      `${i + 1}. ${done.command.padEnd(pad)}  exit ${String(done.exitCode).padEnd(2)} ${seconds}s${count}`
    );
  }

  const passed = failedAt === -1;
  console.log(`\nResult: ${passed ? 'PASS' : 'FAIL'}`);
  process.exitCode = passed ? 0 : 1;
}

main();
