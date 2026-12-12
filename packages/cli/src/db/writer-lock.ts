import { randomUUID } from 'node:crypto';
import { closeSync, openSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export class ProjectWriterBusyError extends Error {
  constructor(pid: number) {
    super(`Another gitforprompts command (PID ${pid}) is writing to this project. Wait for it to finish, then retry.`);
  }
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Only a confirmed dead process can lose its marker. A reused PID may
    // delay recovery, but never allows two live writers.
    return !(error instanceof Error && 'code' in error && error.code === 'ESRCH');
  }
}

export function acquireWriterLock(dbPath: string): () => void {
  const dir = dirname(dbPath);
  const prefix = `${basename(dbPath)}.writer-`;
  const owner = `${prefix}${process.pid}-${randomUUID()}.lock`;
  const ownerPath = join(dir, owner);
  const release = () => rmSync(ownerPath, { force: true });

  function checkForWriters(): void {
    for (const name of readdirSync(dir)) {
      if (name === owner || !name.startsWith(prefix)) continue;
      const marker = /^(\d+)-[a-f0-9-]{36}\.lock$/.exec(name.slice(prefix.length));
      if (!marker) continue;
      const pid = Number(marker[1]);
      if (pid < 1 || pid > 0x7fffffff) continue;
      if (processIsAlive(pid)) throw new ProjectWriterBusyError(pid);
      rmSync(join(dir, name), { force: true });
    }
  }

  checkForWriters();
  // Publish before checking again. A competing writer must see our marker
  // before it can read SQLite, even if both preflight checks passed.
  // Unique names also let several contenders remove a dead marker safely.
  closeSync(openSync(ownerPath, 'wx', 0o600));
  try {
    checkForWriters();
    return release;
  } catch (error) {
    release();
    throw error;
  }
}
