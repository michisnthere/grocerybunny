import { and, eq, gt, lte, sql } from 'drizzle-orm';
import { catalogCollectionRuns } from './schema/index.js';

export const DEFAULT_COLLECTION_LEASE_MS = 5 * 60 * 1000;

function normalizeClaimInput({
  retailerId,
  leaseDurationMs = DEFAULT_COLLECTION_LEASE_MS,
  now = new Date(),
} = {}) {
  if (typeof retailerId !== 'string' || !retailerId) {
    throw new TypeError('retailerId is required.');
  }
  if (
    typeof leaseDurationMs !== 'number' ||
    !Number.isFinite(leaseDurationMs) ||
    leaseDurationMs <= 0
  ) {
    throw new TypeError('leaseDurationMs must be a positive finite number.');
  }
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date.');
  }
  return {
    retailerId,
    leaseDurationMs,
    now,
    leaseExpiresAt: new Date(now.getTime() + leaseDurationMs),
  };
}

async function claimQueued(db, input) {
  const { retailerId, now, leaseExpiresAt } = input;
  const [claimed] = await db
    .update(catalogCollectionRuns)
    .set({
      status: 'running',
      startedAt: now,
      heartbeatAt: now,
      leaseExpiresAt,
    })
    .where(
      and(
        eq(catalogCollectionRuns.retailerId, retailerId),
        eq(catalogCollectionRuns.status, 'queued'),
      ),
    )
    .returning();
  return claimed ?? null;
}

async function reclaimExpired(db, input) {
  const { retailerId, now, leaseExpiresAt } = input;
  const [reclaimed] = await db
    .update(catalogCollectionRuns)
    .set({
      heartbeatAt: now,
      leaseExpiresAt,
      attemptCount: sql`${catalogCollectionRuns.attemptCount} + 1`,
    })
    .where(
      and(
        eq(catalogCollectionRuns.retailerId, retailerId),
        eq(catalogCollectionRuns.status, 'running'),
        lte(catalogCollectionRuns.leaseExpiresAt, now),
      ),
    )
    .returning();
  return reclaimed ?? null;
}

/**
 * Claim the retailer's queued shared run, moving it to `running` with a fresh
 * lease. Returns null when no queued run exists (or another claimer won).
 */
export async function claimQueuedCollectionRun(db, options) {
  const input = normalizeClaimInput(options);
  return db.transaction((tx) => claimQueued(tx, input));
}

/**
 * Reclaim a `running` shared run only after its lease has expired, renewing
 * the lease/heartbeat and incrementing attempt_count in place. An active,
 * unexpired lease is never reclaimed.
 */
export async function reclaimExpiredCollectionRun(db, options) {
  const input = normalizeClaimInput(options);
  return db.transaction((tx) => reclaimExpired(tx, input));
}

function normalizeHeartbeatInput({
  runId,
  leaseDurationMs = DEFAULT_COLLECTION_LEASE_MS,
  now = new Date(),
} = {}) {
  if (typeof runId !== 'string' || !runId) {
    throw new TypeError('runId is required.');
  }
  if (
    typeof leaseDurationMs !== 'number' ||
    !Number.isFinite(leaseDurationMs) ||
    leaseDurationMs <= 0
  ) {
    throw new TypeError('leaseDurationMs must be a positive finite number.');
  }
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('now must be a valid Date.');
  }
  return {
    runId,
    now,
    leaseExpiresAt: new Date(now.getTime() + leaseDurationMs),
  };
}

/**
 * Renew the lease/heartbeat of a still-running run whose lease has not yet
 * expired. Expired or terminal runs cannot be renewed; an expired running run
 * is eligible for reclaim instead.
 */
export async function heartbeatCollectionRun(db, options) {
  const { runId, now, leaseExpiresAt } = normalizeHeartbeatInput(options);
  return db.transaction(async (tx) => {
    const [renewed] = await tx
      .update(catalogCollectionRuns)
      .set({
        heartbeatAt: now,
        leaseExpiresAt,
      })
      .where(
        and(
          eq(catalogCollectionRuns.id, runId),
          eq(catalogCollectionRuns.status, 'running'),
          gt(catalogCollectionRuns.leaseExpiresAt, now),
        ),
      )
      .returning();
    return renewed ?? null;
  });
}

/**
 * Convenience primitive for a worker deciding whether to take work: claim a
 * queued run first, otherwise reclaim an expired running run. The conditional
 * updates inside one transaction make concurrent callers race safely.
 */
export async function claimOrReclaimCollectionRun(db, options) {
  const input = normalizeClaimInput(options);
  return db.transaction(async (tx) => {
    const claimed = await claimQueued(tx, input);
    if (claimed) return claimed;
    return reclaimExpired(tx, input);
  });
}
