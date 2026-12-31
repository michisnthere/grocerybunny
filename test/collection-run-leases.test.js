import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import {
  claimOrReclaimCollectionRun,
  claimQueuedCollectionRun,
  heartbeatCollectionRun,
  reclaimExpiredCollectionRun,
} from '../src/db/collection-runs.js';
import { catalogCollectionRuns } from '../src/db/schema/index.js';
import {
  createTestDb,
  expectDbRejects,
  getRetailer,
} from '../test-support/test-db.js';

let ctx;
let marianos;
let target;
let walmart;
let gardenFresh;

before(async () => {
  ctx = await createTestDb();
  marianos = await getRetailer(ctx.db, 'marianos');
  target = await getRetailer(ctx.db, 'target');
  walmart = await getRetailer(ctx.db, 'walmart');
  gardenFresh = await getRetailer(ctx.db, 'garden-fresh');
});

after(async () => {
  await ctx.close();
});

async function finishRun(runId) {
  await ctx.db
    .update(catalogCollectionRuns)
    .set({ status: 'succeeded', finishedAt: new Date() })
    .where(eq(catalogCollectionRuns.id, runId));
}

test('running collection rows require complete, coherent lease and heartbeat fields', async () => {
  const startedAt = new Date('2026-02-01T12:00:00Z');

  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: marianos.id,
        status: 'running',
        startedAt,
      }),
    'catalog_collection_runs_running_lease',
  );

  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: marianos.id,
        status: 'running',
        startedAt,
        heartbeatAt: new Date(startedAt.getTime() - 1_000),
        leaseExpiresAt: new Date(startedAt.getTime() + 60_000),
      }),
    'catalog_collection_runs_running_lease',
  );

  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: marianos.id,
        status: 'running',
        startedAt,
        heartbeatAt: startedAt,
        leaseExpiresAt: startedAt,
      }),
    'catalog_collection_runs_running_lease',
  );

  const [validRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: marianos.id,
      status: 'running',
      startedAt,
      heartbeatAt: startedAt,
      leaseExpiresAt: new Date(startedAt.getTime() + 60_000),
    })
    .returning();
  assert.equal(validRun.status, 'running');

  await expectDbRejects(
    () =>
      ctx.db
        .update(catalogCollectionRuns)
        .set({ leaseExpiresAt: null })
        .where(eq(catalogCollectionRuns.id, validRun.id)),
    'catalog_collection_runs_running_lease',
  );

  await finishRun(validRun.id);
});

test('claimQueuedCollectionRun moves a queued run to running with a fresh lease', async () => {
  const now = new Date('2026-02-01T13:00:00Z');
  const [queued] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: target.id })
    .returning();

  const claimed = await claimQueuedCollectionRun(ctx.db, {
    retailerId: target.id,
    now,
    leaseDurationMs: 60_000,
  });
  assert.ok(claimed);
  assert.equal(claimed.id, queued.id);
  assert.equal(claimed.status, 'running');
  assert.equal(claimed.attemptCount, 1);
  assert.equal(claimed.startedAt.getTime(), now.getTime());
  assert.equal(claimed.heartbeatAt.getTime(), now.getTime());
  assert.equal(claimed.leaseExpiresAt.getTime(), now.getTime() + 60_000);

  // Once claimed, a second queued claim cannot take the same run.
  const secondClaim = await claimQueuedCollectionRun(ctx.db, {
    retailerId: target.id,
    now,
    leaseDurationMs: 60_000,
  });
  assert.equal(secondClaim, null);

  await finishRun(claimed.id);
});

test('expired leases can be reclaimed and renewed; active leases cannot', async () => {
  const base = new Date('2026-02-01T14:00:00Z');
  const expiredLease = new Date(base.getTime() + 60_000);

  const [expiredRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: marianos.id,
      status: 'running',
      startedAt: base,
      heartbeatAt: base,
      leaseExpiresAt: expiredLease,
    })
    .returning();

  const reclaimNow = new Date(base.getTime() + 120_000);
  const reclaimed = await reclaimExpiredCollectionRun(ctx.db, {
    retailerId: marianos.id,
    now: reclaimNow,
    leaseDurationMs: 60_000,
  });
  assert.ok(reclaimed);
  assert.equal(reclaimed.id, expiredRun.id);
  assert.equal(reclaimed.status, 'running');
  assert.equal(reclaimed.attemptCount, 2);
  assert.equal(reclaimed.startedAt.getTime(), base.getTime());
  assert.equal(reclaimed.heartbeatAt.getTime(), reclaimNow.getTime());
  assert.equal(
    reclaimed.leaseExpiresAt.getTime(),
    reclaimNow.getTime() + 60_000,
  );

  // A second reclaim at the same instant must not race in and bump attempt.
  const duplicateReclaim = await reclaimExpiredCollectionRun(ctx.db, {
    retailerId: marianos.id,
    now: reclaimNow,
    leaseDurationMs: 60_000,
  });
  assert.equal(duplicateReclaim, null);

  // Heartbeat renewal works while the renewed lease is still active.
  const heartbeatNow = new Date(reclaimNow.getTime() + 30_000);
  const renewed = await heartbeatCollectionRun(ctx.db, {
    runId: reclaimed.id,
    now: heartbeatNow,
    leaseDurationMs: 120_000,
  });
  assert.ok(renewed);
  assert.equal(renewed.heartbeatAt.getTime(), heartbeatNow.getTime());
  assert.equal(
    renewed.leaseExpiresAt.getTime(),
    heartbeatNow.getTime() + 120_000,
  );

  // An expired run can no longer be renewed; it is reclaim-eligible instead.
  const afterExpiry = new Date(heartbeatNow.getTime() + 121_000);
  const lateHeartbeat = await heartbeatCollectionRun(ctx.db, {
    runId: reclaimed.id,
    now: afterExpiry,
    leaseDurationMs: 60_000,
  });
  assert.equal(lateHeartbeat, null);

  // A separate retailer's active, unexpired lease is protected from reclaim.
  const [activeRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: target.id,
      status: 'running',
      startedAt: base,
      heartbeatAt: base,
      leaseExpiresAt: new Date(base.getTime() + 600_000),
    })
    .returning();
  const activeReclaim = await reclaimExpiredCollectionRun(ctx.db, {
    retailerId: target.id,
    now: new Date(base.getTime() + 300_000),
    leaseDurationMs: 60_000,
  });
  assert.equal(activeReclaim, null);

  const [activeAfter] = await ctx.db
    .select()
    .from(catalogCollectionRuns)
    .where(eq(catalogCollectionRuns.id, activeRun.id));
  assert.equal(activeAfter.attemptCount, 1);
  assert.equal(activeAfter.heartbeatAt.getTime(), base.getTime());
  assert.equal(
    activeAfter.leaseExpiresAt.getTime(),
    base.getTime() + 600_000,
  );

  await finishRun(reclaimed.id);
  await finishRun(activeRun.id);
});

test('concurrent claims and reclaims have exactly one winner', async () => {
  const now = new Date('2026-02-01T15:00:00Z');
  await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: walmart.id })
    .returning();

  const claimAttempts = await Promise.all(
    Array.from({ length: 5 }, () =>
      claimOrReclaimCollectionRun(ctx.db, {
        retailerId: walmart.id,
        now,
        leaseDurationMs: 60_000,
      }),
    ),
  );
  const claimWinners = claimAttempts.filter(Boolean);
  assert.equal(claimWinners.length, 1);
  assert.equal(claimWinners[0].attemptCount, 1);
  assert.equal(claimWinners[0].status, 'running');

  await finishRun(claimWinners[0].id);

  const expiredStart = new Date(now.getTime() - 600_000);
  const expiredLease = new Date(now.getTime() - 60_000);
  await ctx.db.insert(catalogCollectionRuns).values({
    retailerId: gardenFresh.id,
    status: 'running',
    startedAt: expiredStart,
    heartbeatAt: expiredStart,
    leaseExpiresAt: expiredLease,
  });

  const reclaimAttempts = await Promise.all(
    Array.from({ length: 5 }, () =>
      claimOrReclaimCollectionRun(ctx.db, {
        retailerId: gardenFresh.id,
        now,
        leaseDurationMs: 60_000,
      }),
    ),
  );
  const reclaimWinners = reclaimAttempts.filter(Boolean);
  assert.equal(reclaimWinners.length, 1);
  assert.equal(reclaimWinners[0].attemptCount, 2);
  assert.equal(reclaimWinners[0].status, 'running');

  await finishRun(reclaimWinners[0].id);
});
