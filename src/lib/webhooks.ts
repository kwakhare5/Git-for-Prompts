/**
 * Webhook delivery — fires a signed POST to all registered webhook URLs
 * for a given (ownerId, promptId) pair.
 *
 * Signing: HMAC-SHA256 of the raw JSON body, keyed off SHA-256(secret).
 * The raw secret is returned once on registration to the user; the server stores
 * SHA-256(secret) (`secretHash`) to sign payloads without retaining plaintext secrets.
 *
 * Header: X-GFP-Signature: sha256=<hex-digest>
 * (same convention as GitHub and Stripe — widely understood by CI systems)
 *
 * Transport: we connect to the DNS-pinned IP (anti-rebinding) but TLS SNI and
 * certificate identity must carry the original hostname. `fetch()` derives TLS
 * identity from the URL host (the pinned IP), which fails certificate checks for
 * real domains, so delivery uses `node:https.request` with `servername` set to
 * the original hostname and `Host` set to the original authority.
 *
 * Fire-and-forget: this function never throws or awaits delivery confirmation.
 * Webhook delivery failures are logged but never surface to the user who
 * triggered the version save.
 */

import { createHmac } from 'crypto';
import { request as httpsRequest, type RequestOptions } from 'node:https';
import { isIP } from 'node:net';
import { db } from '@/db';
import { webhooks } from '@/db/schema';
import { eq, or, isNull, and } from 'drizzle-orm';
import { validateWebhookUrl } from './security/ssrf';

export interface WebhookPayload {
  event: 'version.created';
  promptId: string;
  promptName: string;
  versionId: string;
  versionNumber: number;
  commitMessage: string | null;
  variables: string[];
  createdAt: Date;
}

const DELIVERY_TIMEOUT_MS = 10_000;

function stripIpv6Brackets(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '');
}

/**
 * Sends a single POST through `node:https.request`. Never rejects: every
 * outcome (success, non-2xx, network/TLS error, timeout) resolves.
 */
function sendSignedPost(options: RequestOptions, body: string, hookId: string): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    try {
      const req = httpsRequest(options, (res) => {
        const status = res.statusCode ?? 0;
        if (status < 200 || status >= 300) {
          console.warn(`[webhooks] Hook ${hookId} returned ${status}`);
        }
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', (err) => {
          console.error(`[webhooks] Response error for hook ${hookId}:`, err);
          finish();
        });
        res.resume(); // Drain the body so the socket is released
      });

      // node:https.request never follows redirects; 3xx responses are only logged.
      req.on('timeout', () => {
        req.destroy(new Error(`Webhook delivery timed out after ${DELIVERY_TIMEOUT_MS}ms`));
      });
      req.on('error', (err) => {
        console.error(`[webhooks] Delivery failed for hook ${hookId}:`, err);
        finish();
      });
      req.end(body);
    } catch (err) {
      console.error(`[webhooks] Delivery failed for hook ${hookId}:`, err);
      finish();
    }
  });
}

async function deliverWebhook(params: {
  hookId: string;
  originalUrl: string;
  pinnedUrl: string;
  body: string;
  signature: string;
  event: string;
}): Promise<void> {
  try {
    const original = new URL(params.originalUrl);
    const pinned = new URL(params.pinnedUrl);
    const pinnedHostname = stripIpv6Brackets(pinned.hostname);
    const originalHostname = stripIpv6Brackets(original.hostname);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Content-Length': String(Buffer.byteLength(params.body)),
      'X-GFP-Signature': `sha256=${params.signature}`,
      'X-GFP-Event': params.event,
      'User-Agent': 'GitForPrompts/1.0',
      'Host': original.host,
    };

    const options: RequestOptions = {
      hostname: pinnedHostname,
      port: 443,
      path: `${original.pathname}${original.search}`,
      method: 'POST',
      headers,
      timeout: DELIVERY_TIMEOUT_MS,
      rejectUnauthorized: true,
    };

    // TLS certificate verification checks `servername` (SNI + identity), not the
    // Host header or the connected IP. DNS names need their name here; IP
    // literals must omit it so Node verifies the IP SAN.
    if (!isIP(originalHostname)) {
      options.servername = originalHostname;
    }

    await sendSignedPost(options, params.body, params.hookId);
  } catch (err) {
    // URL parsing / option building failures are absorbed too.
    console.error(`[webhooks] Delivery failed for hook ${params.hookId}:`, err);
  }
}

/**
 * Fire all matching webhooks for a version save.
 * Matches hooks where promptId = this prompt OR promptId IS NULL (global).
 * Non-blocking — call with `void fireWebhooks(...)`.
 */
export async function fireWebhooks(
  ownerId: string,
  payload: WebhookPayload
): Promise<void> {
  // Find all hooks for this user that match this prompt or are global
  let hooks: { id: string; url: string; secretHash: string }[];
  try {
    hooks = await db
      .select({ id: webhooks.id, url: webhooks.url, secretHash: webhooks.secretHash })
      .from(webhooks)
      .where(
        and(
          eq(webhooks.ownerId, ownerId),
          or(eq(webhooks.promptId, payload.promptId), isNull(webhooks.promptId))
        )
      );
  } catch (err) {
    console.error('[webhooks] Failed to query webhooks:', err);
    return;
  }

  if (hooks.length === 0) return;

  const body = JSON.stringify(payload);

  // Fire all hooks concurrently, absorb individual failures
  await Promise.allSettled(
    hooks.map(async (hook) => {
      // 1. SSRF pre-flight validation & IP resolution
      const ssrfCheck = await validateWebhookUrl(hook.url);
      if (!ssrfCheck.valid) {
        console.warn(
          `[webhooks] Blocked delivery for hook ${hook.id}: SSRF validation failed (${ssrfCheck.reason})`
        );
        return;
      }

      const sig = createHmac('sha256', hook.secretHash).update(body).digest('hex');

      await deliverWebhook({
        hookId: hook.id,
        originalUrl: hook.url,
        pinnedUrl: ssrfCheck.pinnedUrl || hook.url,
        body,
        signature: sig,
        event: payload.event,
      });
    })
  );
}
