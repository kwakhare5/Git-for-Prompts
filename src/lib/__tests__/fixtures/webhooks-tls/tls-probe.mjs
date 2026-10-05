/**
 * Local-only TLS probe for the webhook delivery harness.
 *
 * Runs in a child process started with NODE_EXTRA_CA_CERTS pointing at
 * ./ca.pem so the test CA is trusted. It performs two requests against a
 * loopback HTTPS server whose certificate only covers DNS:webhook.test:
 *
 *   a) fetch() pinned to https://127.0.0.1:<port> with `Host: webhook.test`
 *      (the old delivery shape) and records the certificate error.
 *   b) https.request() pinned to the same IP but with `servername: webhook.test`
 *      (the fixed delivery shape) and records the response.
 *   c) https.request() pinned to the same IP with the test CA passed explicitly
 *      and `servername: ''` forced (Node's agent otherwise derives SNI from the
 *      Host header), proving the identity check falls back to the IP and does
 *      not depend on NODE_EXTRA_CA_CERTS being honoured by fetch().
 *
 * No DNS, no external network: every connection targets 127.0.0.1.
 * Output: a single JSON line on stdout.
 */
import https from 'node:https';
import { readFileSync } from 'node:fs';

const port = Number(process.argv[2]);
const caPath = process.argv[3];
const host = '127.0.0.1';
const originalHost = 'webhook.test';

function describeError(err) {
  const chain = [];
  let current = err;
  while (current && chain.length < 10) {
    if (current instanceof Error) {
      chain.push({
        name: current.name,
        message: current.message,
        code: typeof current.code === 'string' ? current.code : null,
        errno: typeof current.errno === 'string' ? current.errno : null,
      });
    } else {
      chain.push({ name: 'non-error', message: String(current), code: null, errno: null });
    }
    current = current.cause;
  }
  return chain;
}

async function probeFetch() {
  try {
    const res = await fetch(`https://${host}:${port}/hook`, {
      method: 'POST',
      headers: { Host: originalHost },
      body: '{}',
    });
    return { ok: true, status: res.status };
  } catch (err) {
    return { ok: false, chain: describeError(err) };
  }
}

function probeHttpsRequest({ servername, ca } = {}) {
  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: host,
        port,
        path: '/hook',
        method: 'POST',
        ...(servername !== undefined ? { servername } : {}),
        ...(ca ? { ca } : {}),
        headers: { Host: originalHost, 'Content-Type': 'application/json' },
        rejectUnauthorized: true,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve({ ok: true, status: res.statusCode, body }));
        res.on('error', (err) => resolve({ ok: false, chain: describeError(err) }));
      }
    );
    req.on('error', (err) => resolve({ ok: false, chain: describeError(err) }));
    req.end('{}');
  });
}

const fetchResult = await probeFetch();
const requestResult = await probeHttpsRequest({ servername: originalHost });
const explicitCaResult = await probeHttpsRequest({
  servername: '',
  ca: readFileSync(caPath, 'utf8'),
});

process.stdout.write(
  JSON.stringify({
    extraCaCerts: process.env.NODE_EXTRA_CA_CERTS ?? null,
    fetchResult,
    requestResult,
    explicitCaResult,
  }) + '\n'
);
