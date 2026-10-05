/**
 * Local-only TLS harness for webhook delivery.
 *
 * The loopback HTTPS server below presents a certificate whose only SAN is
 * DNS:webhook.test (signed by the committed test CA). A child process, started
 * with NODE_EXTRA_CA_CERTS pointing at that CA, then:
 *
 *   (a) fetch('https://127.0.0.1:<port>/hook', { headers: { Host: 'webhook.test' } })
 *       — the previous delivery shape. fetch/undici derives TLS identity from the
 *       URL host (the pinned IP), so the handshake fails certificate identity.
 *   (b) https.request({ hostname: '127.0.0.1', servername: 'webhook.test', ... })
 *       — the fixed delivery shape. SNI + identity use webhook.test, so it succeeds.
 *   (c) the same request with `servername: ''` (Node's agent otherwise derives
 *       SNI from the Host header) and an explicit `ca`, proving the identity
 *       failure independently of NODE_EXTRA_CA_CERTS support.
 *
 * No DNS and no external network: every connection targets 127.0.0.1.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURE_DIR = fileURLToPath(new URL('./fixtures/webhooks-tls/', import.meta.url));
const CA_PATH = join(FIXTURE_DIR, 'ca.pem');
const CERT_PATH = join(FIXTURE_DIR, 'server.pem');
const KEY_PATH = join(FIXTURE_DIR, 'server-key.pem');
const PROBE_PATH = join(FIXTURE_DIR, 'tls-probe.mjs');

interface ProbeErrorEntry {
  name: string;
  message: string;
  code: string | null;
  errno: string | null;
}

interface ProbeAttempt {
  ok: boolean;
  status?: number;
  body?: string;
  chain?: ProbeErrorEntry[];
}

interface ProbeOutput {
  extraCaCerts: string | null;
  fetchResult: ProbeAttempt;
  requestResult: ProbeAttempt;
  explicitCaResult: ProbeAttempt;
}

function runProbe(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PROBE_PATH, String(port), CA_PATH], {
      env: { ...process.env, NODE_EXTRA_CA_CERTS: CA_PATH },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error(`TLS probe did not finish within 20s. stderr: ${stderr}`));
    }, 20_000);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`TLS probe exited with code ${code}. stderr: ${stderr}`));
        return;
      }
      resolve(stdout);
    });
  });
}

function parseProbe(output: string): ProbeOutput {
  const lines = output
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
  const last = lines.at(-1);
  if (!last) throw new Error(`TLS probe produced no output: ${JSON.stringify(output)}`);
  return JSON.parse(last) as ProbeOutput;
}

function findCertificateIdentityError(attempt: ProbeAttempt): ProbeErrorEntry | undefined {
  return attempt.chain?.find((entry) => entry.code === 'ERR_TLS_CERT_ALTNAME_INVALID');
}

let server: Server;
let port: number;
const receivedHosts: (string | undefined)[] = [];

beforeAll(async () => {
  server = createServer(
    { cert: readFileSync(CERT_PATH), key: readFileSync(KEY_PATH) },
    (req, res) => {
      receivedHosts.push(req.headers.host);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
    }
  );

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected the TLS harness server to listen on a TCP port');
  }
  port = address.port;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('webhook TLS identity vs pinned IP', () => {
  it('fails fetch() pinned to the IP but succeeds with https.request() + servername', async () => {
    const probe = parseProbe(await runProbe(port));

    expect(probe.extraCaCerts).toBe(CA_PATH);

    // (a) Old delivery shape: fetch() to the pinned IP with a Host header.
    // Certificate identity is checked against 127.0.0.1, not webhook.test.
    const fetchFailure = findCertificateIdentityError(probe.fetchResult);
    expect(fetchFailure).toBeDefined();
    expect(fetchFailure?.code).toBe('ERR_TLS_CERT_ALTNAME_INVALID');
    expect(fetchFailure?.message).toContain('Hostname/IP does not match certificate');
    expect(fetchFailure?.message).toContain('127.0.0.1');

    // (c) Same identity check with an explicit CA, independent of
    // NODE_EXTRA_CA_CERTS support in the child's fetch implementation.
    const explicitCaFailure = findCertificateIdentityError(probe.explicitCaResult);
    expect(explicitCaFailure).toBeDefined();
    expect(explicitCaFailure?.code).toBe('ERR_TLS_CERT_ALTNAME_INVALID');

    // (b) Fixed delivery shape: pinned IP + servername = original hostname.
    expect(probe.requestResult.ok).toBe(true);
    expect(probe.requestResult.status).toBe(200);

    // Only the SNI request completed a handshake and reached the server.
    expect(receivedHosts).toEqual(['webhook.test']);
  }, 30_000);
});
