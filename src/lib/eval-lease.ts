import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { evaluationLeases } from '@/db/schema';

export const EVAL_LEASE_HEARTBEAT_MS = 20_000;
const EVAL_LEASE_TTL_MS = 90_000;
const leaseDeadline = sql`clock_timestamp() + ${EVAL_LEASE_TTL_MS} * interval '1 millisecond'`;
const isLive = sql`${evaluationLeases.expiresAt} > clock_timestamp()`;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function claimEvaluationLease(promptId: string): Promise<EvaluationLease | null> {
  const token = randomUUID();
  // This statement claims the lease and commits before any provider runs.
  const [claim] = await db.insert(evaluationLeases)
    .values({ promptId, token, expiresAt: leaseDeadline })
    .onConflictDoUpdate({
      target: evaluationLeases.promptId,
      set: { token, expiresAt: leaseDeadline },
      setWhere: sql`${evaluationLeases.expiresAt} <= clock_timestamp()`,
    })
    .returning({ token: evaluationLeases.token });
  return claim ? new EvaluationLease(promptId, token) : null;
}

export class EvaluationLease {
  constructor(readonly promptId: string, private readonly token: string) {}

  private ownedRow() {
    return and(eq(evaluationLeases.promptId, this.promptId), eq(evaluationLeases.token, this.token));
  }

  async renew(executor: typeof db | Transaction = db): Promise<void> {
    const [refreshed] = await executor.update(evaluationLeases)
      .set({ expiresAt: leaseDeadline })
      .where(and(this.ownedRow(), isLive))
      .returning({ token: evaluationLeases.token });
    if (!refreshed) throw new Error('Evaluation lease expired. Retry the evaluation to resume saved work.');
  }

  async release(): Promise<void> {
    await db.delete(evaluationLeases).where(this.ownedRow());
  }

  providerRequest(signal: AbortSignal) {
    return {
      signal,
      beforeFetch: async () => {
        const started = performance.now();
        await this.renew();
        // A suspended process may resume after even a successful renewal has expired.
        if (performance.now() - started >= EVAL_LEASE_TTL_MS) {
          throw new Error('Evaluation lease expired. Retry the evaluation to resume saved work.');
        }
      },
    };
  }
}
