# DC3.6 — Freshness, Caching, and Background Processing

**Status:** Design proposal for owner review. No Inngest function, API route, database migration, schema change, validation code, live collection, deployment, commit, or push was made.

**Date:** 2027-01-01

**Scope:** Background processing for on-demand collection, shared catalog reuse, freshness decisions, failure recovery, and per-user deal generation. It uses the approved stack: Vercel Node.js functions, Neon PostgreSQL, Drizzle, and Inngest. It adds no scheduled collection, recurring jobs, or second locking system.

**Labels:**

- **Approved requirement** — set by `AGENTS.md`, DC3.1–DC3.5, or owner direction.
- **Proposed rule** — recommended design for owner review.
- **Open decision** — needs owner approval or platform configuration.

---

## 1. Basis and current implementation

### 1.1 Documents and code reviewed

- DC3.1 — pipeline, shared runs, on-demand flow, freshness principles, failure classes, shared reuse.
- DC3.2 — target source/location/authorization tables, run `source_id`/`authorization_id`/locations, generation request fields, idempotency keys.
- DC3.3 — current permission gate, expiry at read time, suspension/revocation, removal duties.
- DC3.4 — retrieval limits, extraction boundaries, model cost stop conditions, failures.
- DC3.5 — validation states, deal qualification, catalog write/idempotency rules, freshness TTL open decision.
- `src/db/collection-runs.js` — current claim, reclaim, heartbeat, and combined helpers.
- `src/db/schema/collections.js`, `src/db/schema/generation.js`, `src/db/schema/catalog.js`.
- `drizzle/0003_collection_runs.sql`, `drizzle/0005_deal_generation.sql`, `drizzle/0007_hardening.sql`.
- `src/deals/dealGenerationService.js` — current frontend prototype only; no server generation or retailer calls.

### 1.2 Current state

- **Inngest is not implemented yet.** `package.json` has no Inngest dependency, and there are no API routes or Inngest serve/function files. The current frontend generation service simulates progress and uses local fixtures/localStorage.
- **Collection-run tables and lease helpers exist.** `catalog_collection_runs` currently supports only `trigger = 'on_demand'`, statuses `queued`, `running`, `succeeded`, `partial`, `failed`, `cancelled`, `timed_out`; lease/heartbeat checks from migration 0007; and a partial unique index on `retailer_id` where status is `queued` or `running`.
- **Current helpers are retailer-scoped.** `claimQueuedCollectionRun`, `reclaimExpiredCollectionRun`, `heartbeatCollectionRun`, and `claimOrReclaimCollectionRun` filter by `retailer_id` and do not fence writes by the run attempt.
- **Generation tables exist as a foundation.** `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, and `generated_collection_items` exist with status/timestamp constraints and user idempotency. DC3.2 adds location, source, authorization, unavailable reason, and snapshot provenance fields.
- **DC3.2 draft proposed changing active-run uniqueness from retailer to source.** Final V1 keeps the retailer-scoped partial unique index and retailer-scoped helpers; one run selects one source, and multiple sources or locations for one retailer are serialized (DC3.8 D5).
- **No retailer is authorized.** The design starts with zero eligible sources. Do not create live runs for blocked sources.

### 1.3 Core rules

1. **Neon PostgreSQL is the source of truth.** Run status, leases, freshness inputs, generation request state, catalog rows, and snapshots live in the database. Inngest coordinates execution and retries only.
2. **On-demand only.** No scheduled collection, prewarming, recurring freshness job, scheduled reaper, or cron cleanup is introduced. Freshness and expiry are computed at read time.
3. **One lock system only.** The partial unique active-run index plus the run lease/heartbeat/attempt transition helpers are the only collection lock. Inngest concurrency keys are an additional guard, not a correctness lock.
4. **One retailer, one active run.** A retailer has at most one `queued`/`running` run (DC3.8 D5). One run selects one source and covers one or more approved locations. Multiple sources or locations for one retailer are serialized and never run concurrently.
5. **Shared work.** Users reuse the same catalog and attach to the same active collection run. Do not fetch per user.
6. **Failures stay isolated.** One retailer/source/page failure must not block usable results from another retailer/source/page.
7. **Keep old history.** Failed or partial refresh never deletes or rewrites the last successful catalog. Read-time status marks it stale or expired.

---

## 2. Freshness policy

### 2.1 Separate clocks and facts

Do not use one “last updated” value. Keep these facts separate:

| Fact | Where it comes from | It answers |
| --- | --- | --- |
| **Source publication validity** | Adapter/source fields, flyer/item `valid_from`/`valid_until`, current-offer contract for API/feed. | Is the publication/offer valid for this time? |
| **Last successful retrieval** | Latest terminal `succeeded` or accepted-partial run for the source/location, with accepted usable data. Use `finished_at`/artifact `retrieved_at`. | When did we last get usable data? |
| **Catalog freshness** | Last successful retrieval + source freshness TTL (`retailer_sources.freshness_override_minutes` if set, else `retailers.catalog_fresh_for_minutes`). | Is that retrieval recent enough to treat the catalog as fresh? |
| **Promotion expiration** | Each promotion’s `valid_from`/`valid_until` (and freshness basis for API/feed with null dates). | Is this specific offer current? |
| **Permission state** | Current approved authorization with dates, current source enabled/status, review due, location scope, and action flags. | May we retrieve, show, compare, or snapshot this source now? |
| **Run state** | `catalog_collection_runs.status`, lease, heartbeat, attempt count, active run for retailer. | Is collection queued/running, or did it fail/time out? |

### 2.2 Freshness state definitions

These states apply to a **source at a location** for a requested use. A retailer aggregate state is derived from its active source/location branches.

| State | Meaning | Current display/use | Refresh needed? |
| --- | --- | --- | --- |
| **Fresh** | Permission allows use; publication/offers are current; the latest successful retrieval is within the source TTL; no blocking source/location failure; data passes validation and current display rules. | Use shared catalog. Verified current deals and verified savings are allowed for current accepted offers. | No, unless the user demands it and TTL just changed. Reuse within TTL. |
| **Stale** | There is previously accepted data and permission allows storage, but the last successful retrieval is older than the TTL, **or** the latest refresh failed/timed out/lease expired while catalog data remains; publication may still be within printed dates. | Preserve data, but mark it stale. Do not present stale prices as verified current deals or verified savings. Default generation policy withholds stale branches from verified deals and marks `stale_data`; optional flagged-stale fallback is an open decision. | Yes, on demand. Attach to an active run or request one if permission allows. |
| **Expired** | Publication validity ended (`valid_until <= now`), or a document flyer window ended, or all otherwise usable promotions are expired. Permission may still allow history, but not current display. | Never show expired offers as current deals or current comparisons. Keep history and saved snapshots. | Yes, if source permission is active and a fresh publication can be collected. |
| **Unavailable** | No usable accepted data for the source/location, or permission is blocked/expired/revoked/suspended, source is disabled, no approved source exists, or the latest collection failed with no prior usable data. | Do not show offers. Return a safe reason such as `permission_required`, `no_source`, `collection_failed`, or `unavailable`. | Only after the blocking reason is fixed; otherwise do not call the adapter. |
| **Partially available** | Some usable current data exists, but not all of the source/location/page/retailer scope is usable: for example a partial run accepted some pages, or one retailer branch is fresh while another is stale/unavailable/failed. | Show only usable fresh accepted data for the available scope, with warnings for the missing scope. Do not present missing/stale parts as verified. | Yes for the missing/stale part, if permission allows. |

**Important:** a **fresh retrieval does not validate every promotion**. A run can be Fresh while some promotions inside it are expired, future-dated, unverified, rejected, store-only for another store, or condition-restricted. Promotion-level read checks always run.

### 2.3 Deterministic precedence at read time

Evaluate in this order. The first blocking condition wins for that source/location:

1. **Permission/use gate:** current approved authorization, enabled active source, effective/not expired/review not overdue, location covered, action/display/snapshot flags. If blocked → **Unavailable** (and apply DC3.3 removal/hide rules).
2. **Publication validity:** if the publication/offer is past `valid_until` or its flyer window ended → **Expired** for those offers. If no current valid offer remains → **Expired**.
3. **Retrieval freshness:** if no successful usable retrieval exists → **Unavailable** unless a usable partial exists, which is **Partially available**. If latest usable retrieval is older than TTL or the last refresh failed while old data remains → **Stale** (or **Partially available** when only some scope is stale/failed).
4. **Partial completeness:** if some approved locations/pages/retrievals are usable and some are blocked/stale/expired/failed → **Partially available**.
5. **Current promotion filter:** individual candidates/promotions must still be accepted, current (`valid_from` null or <= now; `valid_until` null or > now for current offers), fresh-basis valid, permission-current, and not superseded/unverified. A Fresh source can return zero current deals.

These checks run in read queries/generation steps. Do not depend on a stored `promotions.status` or job to hide expired data.

### 2.4 Freshness formulas

For each source/location:

```text
ttl_minutes = source.freshness_override_minutes
              ?? retailer.catalog_fresh_for_minutes

fresh_until = last_successful_usable_at + ttl_minutes

is_fresh_retrieval = now < fresh_until
                      AND latest_refresh_not_blocking_failed
                      AND current_permission_allows_use

offer_is_current = accepted_validation
                   AND (valid_from IS NULL OR valid_from <= now)
                   AND (valid_until IS NULL OR valid_until > now)
                   AND freshness_basis_valid_for_source
                   AND source_permission_current
```

- `last_successful_usable_at` uses the latest run that ended `succeeded` or `partial` and committed at least one accepted current catalog row for that source/location. A partial run marks its incomplete scope partially available, not globally fresh.
- API/feed offers with null dates are current only when the source contract says the response represents current offers and `is_fresh_retrieval` is true. Document flyer offers without readable dates are `unverified` per DC3.5 and do not become current because a run succeeded.
- If source contract says an API/feed response is a current snapshot, run success time can establish freshness. Do not invent publication dates.
- TTL is per source, not global. Proposed starting values (open decision):
  - `official_api` / `partner_feed`: 15 minutes by default.
  - `permitted_pdf`: 6 hours by default, and never outside printed validity.
  - `permitted_webpage` / `permitted_image`: 60 minutes by default.
  - Store-specific agreements can override with `freshness_override_minutes`; never use a value longer than the agreement allows.
- If a source can change prices without a validity date, TTL must reflect the agreement/feed cadence. The owner must set these values before activation.

### 2.5 Freshness state machine

```mermaid
stateDiagram-v2
    [*] --> unavailable: no usable data / no permission

    unavailable --> fresh: successful run with current usable data
    unavailable --> partially_available: partial run with some usable current scope

    fresh --> stale: TTL passed or refresh failed while data remains
    fresh --> expired: publication/promotions pass valid_until
    fresh --> unavailable: permission blocked/revoked or data removed
    fresh --> partially_available: source/location scope only partly usable

    stale --> fresh: successful refresh with current usable data
    stale --> expired: publication/promotions pass valid_until
    stale --> unavailable: permission blocked or no usable data remains
    stale --> partially_available: some scope refreshed/usable, some still stale/failed

    partially_available --> fresh: all scope refreshed and current
    partially_available --> stale: usable scope ages or refresh fails
    partially_available --> expired: usable offers expire
    partially_available --> unavailable: no usable current scope or permission blocked

    expired --> fresh: new valid publication collected
    expired --> unavailable: no current publication and permission blocked
```

**Aggregate retailer view:** `partially_available` if selected branches mix Fresh with Stale/Expired/Unavailable/Failed; otherwise the single branch state if one branch; `unavailable` if all branches are Unavailable.

### 2.6 Shared reuse and cache rules

- The shared Neon catalog is the cross-user cache. Do not cache retailer responses per user.
- A generation request checks freshness for each selected retailer/location. Fresh data is reused without creating a run. Multiple users within the TTL share that same data.
- One active run per retailer serves all attached requests for locations covered by that run. More users attach to it; they do not create more retailer calls. A retailer run never mixes sources.
- No CDN/in-process cache for authenticated responses. A public catalog cache is allowed only with revalidation and permission checks; V1 can skip it.
- Freshness is derived at read time, so no scheduled job is required for expiry. Promotion validity and permission expiry take effect immediately on the next query.

---

## 3. On-demand collection flow (Generate My Deals)

`POST` generation API flow. All API work is bounded; long work moves to Inngest after the database commit.

```mermaid
sequenceDiagram
    actor U as User
    participant API as Vercel Node API
    participant DB as Neon PostgreSQL
    participant ING as Inngest
    participant COL as Collection workflow
    participant GEN as Generation workflow

    U->>API: Generate My Deals (session + preferences + idempotency key)
    API->>DB: Read preferences, selected retailers, location scope
    API->>DB: Check permission + current freshness per selected retailer
    API->>DB: Create generation request + request-retailer rows (idempotent)
    alt Fresh shared catalog exists
        API->>DB: Mark branch using_fresh_catalog, link data_as_of
    else Missing / stale / expired, source allowed
        API->>DB: Attach to active run or insert queued run + locations
    else Blocked / no source
        API->>DB: Mark branch unavailable with safe reason
    end
    API->>DB: Commit request
    API->>ING: Emit generation/requested after commit
    API-->>U: Return request ID (queued)
    par Collection only where needed
        ING->>COL: catalog/collection.requested (run ID)
        COL->>DB: Claim/reclaim lease, collect, extract, validate, persist
        COL->>DB: Finalize run status + counts
    and Generation
        ING->>GEN: generation/requested (request ID)
        GEN->>DB: Reuse fresh / wait for attached runs; check status with durable waits
        GEN->>DB: Generate from usable current data; mark partial/complete/failed
    end
    U->>API: Poll request status
    API-->>U: Status, warnings, preview/save result
```

### 3.1 API steps

1. **Read server preferences.** Authenticate with the Better Auth session. Derive `user_id` only from the session. Load selected retailers, canonical categories, product interests, and selected locations from the server-side preference store (DC3.8 D4). Store a normalized `preferences_snapshot` on the request. A request needs at least one retailer and at least one category, matching existing readiness rules; enforce server-side, not only in the UI. Do not trust preference or location data from the request body.
2. **Resolve retailers and location scope.** Filter to supported, in-scope retailers. V1 requires one explicitly user-selected active location per retailer (DC3.8 D2). If a selected retailer has no selected location, return `location_required` before creating a request or run. If the location is inactive, unsupported, or not authorized, return `location_unavailable` / `location_requires_reselection`. Do not guess or assign a default store.
3. **Check permissions.** For each retailer/location, select an eligible source by approved priority and check current authorization/source/location/version/date/action flags for every planned operation: retrieval, OCR/AI (if used), temporary/raw/page/derived storage, price history, publication, display, comparison, and snapshot (DC3.3/DC3.8 D6). If the request includes save/export, check those flags before offering that action. If permission is blocked, expired, revoked, suspended, narrowed, or source disabled → branch `unavailable` (`permission_required`); create no run and call no adapter. Use the restricted DB permission function as the final authority.
4. **Check shared catalog freshness.** Evaluate the section 2 state for each retailer/location using:
   - accepted current catalog rows for the location/source, with current permission;
   - latest usable successful/partial run and its `finished_at`/artifact time;
   - source TTL and publication validity;
   - any active queued/running run for the retailer (V1 lock scope).
   Record a snapshot of the decision on the request-retailer row where the DC3.2 fields allow; do not store raw content.
5. **Reuse fresh catalog data.** If the state is **Fresh** and usable current deals exist, set the branch to `using_fresh_catalog`, link the latest run/source/authorization, and set `data_as_of`. Do not create a collection run. If Fresh has zero matching deals, still reuse it and let generation produce an empty-but-usable branch (`completed` with no items for that branch); do not trigger a pointless refresh solely for zero category matches.
6. **Request collection only where needed.** If state is Stale, Expired, Unavailable (but permission allows retrieval), or no usable data exists, choose the eligible source and request collection. In one transaction:
   - Create the queued run through the restricted DB function with `source_id`, `authorization_id`, `retailer_id`, `trigger = 'on_demand'`, and the complete run-location set. The function inserts the run and its location rows together and validates the whole set.
   - If creation conflicts on the retailer active-run unique index, select the existing `queued`/`running` run for that retailer and use it. Do not create a second run for another source or location.
   - Set the request-retailer row to `waiting_for_collection`, link the run, source, authorization, and location. Use `unavailable_reason` for blocked/no-source branches instead.
   - Commit before emitting any event.
7. **Attach to an existing active retailer run when appropriate.** Attach when the active run covers the user's selected location. If it is `queued` and does not cover the location, then in one transaction lock the run row (`SELECT ... FOR UPDATE` or equivalent), recheck `status = 'queued'`, verify the run source authorization covers the location and the source can serve it, add the location through the restricted function, and attach; never change the run source. The claim transaction takes the same row lock before it changes `queued` to `running`, so a worker cannot claim the run while another transaction is extending its location set. If the lock shows the run is already `running`, use the `running` branch instead. If it is `running` and does not cover the location, do not attach and do not create a second run; mark the branch `unavailable` with `collection_busy_other_location`. If its lease is valid, wait. If it is `queued`, it may not have an event yet: emit the same deterministic event ID again after commit. If it is `running` with an expired lease, do not start a second run: after the lease expiry, a redrive event may ask a worker to reclaim it (section 4.4). Do not mix locations or sources silently.
8. **Continue when individual retailers finish or fail.** The API emits one `generation/requested` event after commit. Inngest generation branches run independently per request-retailer. A failed collection, permission block, or timeout marks only that branch; other branches continue.
9. **Generate from usable data.** When branches settle, select accepted, current, permission-allowed offers for each usable branch, apply user preferences/ranking (DC3.1/DC3.5), and write request status:
   - `completed`: every selected retailer branch produced usable data (even if a branch has zero matching deals).
   - `partial`: at least one usable branch and at least one branch unavailable/failed/stale-blocked.
   - `failed`: no branch produced usable data.
   Warnings name affected retailers and safe reasons. Only usable data enters the preview/snapshot; stale, expired, unverified, and blocked data never appears as verified current offers.

### 3.2 What is reusable when a refresh fails

- If a Fresh branch was reused before the request and another retailer needs collection, the Fresh branch stays usable even if the other collection fails.
- If the user asks for a Stale branch and collection fails, the old accepted catalog remains stored and marked **Stale**. By default it is excluded from verified generation items and the branch is `unavailable` with `stale_data`; the failure is recorded. Whether to allow a clearly labeled stale fallback is open decision 2 in section 10.
- An Expired branch is never shown as current even if collection fails. Its old rows stay for history.
- A failed branch does not erase a previously Fresh branch's data; freshness is evaluated per source/location, not per request.

---

---

## 4. Inngest workflow design

Inngest is a coordinator. It carries IDs, runs durable steps, applies concurrency keys, retries transient failures, and sleeps between checks. It does not store catalog truth, permission truth, or generation results. The database is read at every decision point.

### 4.1 Events and function concurrency

| Event | Payload (IDs/control only) | Event ID / dedupe | Function | Concurrency key |
| --- | --- | --- | --- | --- |
| `generation/requested` | `{ requestId }` | `generation-request:<requestId>` | `generate-deals` | `generation:<requestId>`, limit 1 |
| `catalog/collection.requested` | `{ runId, sourceId, retailerId, locationIds }` | `collection-run:<runId>:start` | `collect-source` | `collection:<retailerId>`, limit 1 |
| `catalog/collection.redrive` | `{ runId, sourceId, retailerId, reason, observedLeaseExpiresAt }` | `collection-run:<runId>:recover:<observedLeaseExpiresAt>` | `collect-source` | `collection:<retailerId>`, limit 1 |
| `catalog/collection.finished` (optional wake-up) | `{ runId, sourceId, status, finishedAt }` | no correctness use | optional notification | none or per request |

Rules:

- Event payloads carry no secrets, user tokens, preferences, raw flyer content, or model output. The function loads authorized data from Neon by ID.
- Verify Inngest request signatures on the serve endpoint. Do not accept unsigned workflow calls.
- `collection:<retailerId>` with limit 1 is a second guard only (DC3.8 D5). The retailer partial unique active-run index and lease/attempt fence are the correctness guard.
- A global collection function concurrency cap (proposed 2–3 across sources) limits total contention; it must be configurable and below platform limits. Do not let the global cap create a correctness lock or starve one source permanently; queued work remains in the database.
- `catalog/collection.finished` is only a wake-up hint. The generation workflow always checks the database, so a lost or early notification cannot leave a request stuck.
- Do not emit a collection event before the run and its locations commit. If event emission fails after commit, a queued run can be redriven by a later on-demand request using the same event ID.

### 4.2 Collection workflow

```mermaid
flowchart TD
    A[Event catalog/collection.requested or redrive] --> B[Step: validate payload + load run context]
    B --> C{Claim or reclaim lease by retailer/run}
    C -- no claim / unexpired lease owned by another worker --> Z[Exit without work]
    C -- claimed attempt N --> D[Step: load source, authorization, locations, adapter config]
    D --> E{Permission + run state still valid?}
    E -- blocked/expired/cancelled --> F[Finalize blocked/cancelled, no adapter call]
    E -- valid --> G[Step: discover approved references]
    G --> H{References within caps?}
    H -- no/error --> F
    H -- yes --> I[Step: retrieve artifact(s) via shared HTTP helper]
    I --> J[Store artifact metadata; ephemeral bytes per DC3.4]
    J --> K[Step: describe pages / validate PDF or image]
    K --> L[Step batches: extract, validate, normalize, write accepted rows]
    L --> M{Lease still owned?}
    M -- lost --> Z
    M -- yes, work remains --> L
    L --> N[Step: finalize run status, counts, error code]
    N --> O[Optional catalog/collection.finished wake-up]
```

#### Durable step boundaries

Use unique, deterministic step IDs so an Inngest retry skips completed steps and reuses existing database rows. Proposed boundaries:

1. `claim-and-load` — validate event and claim queued or reclaim expired run with attempt count in one database transaction. The transaction locks the run row (`SELECT ... FOR UPDATE` or equivalent) before checking status/changing it to `running`, then reloads the run, source, authorization, and complete location set under that lock. Queued-run location addition takes the same lock, so the claimed worker always sees every location that was added before the claim committed. If another unexpired worker owns it, exit cleanly with no writes.
2. `check-permission` — re-check the DC3.3 gate and run lease/attempt. No adapter call on a block. If permission expired/revoked/suspended mid-run, finish as `cancelled`/blocked (or leave terminal state already set by operator) and stop.
3. `discover` — call the approved adapter discovery method. Persist only bounded reference metadata; no adapter network call on retry if the previous result is stored/returned by the step.
4. `retrieve-<reference>` — fetch through the shared HTTP helper with DC3.4 limits (timeouts, size caps, redirects, rate limit, content sniff). Write artifact metadata idempotently by `(run_id, sha256)`/reference. One fetched byte snapshot per run; do not mix versions. Renew heartbeat/lease at step start/end.
5. `describe-<artifact>` — PDF page count/text layer, image validation, page manifest in `source_pages`; no raw bytes in PostgreSQL.
6. `extract-page-<page-or-batch>` — run deterministic/approved extraction in bounded page batches. Use DC3.4 `extraction_key` and DC3.5 idempotent catalog write keys. A batch should contain few enough pages that its wall time is safely below the lease duration. Re-check model budget/cost stop before any model call. Renew lease between batches.
7. `finalize-run` — conditional on run ID, `status = 'running'`, and expected `attempt_count`. Derive counts from persisted rows, set terminal status/error code/finished time, and optionally emit `catalog/collection.finished`. A lost attempt cannot finalize.

Every catalog write transaction checks that the run is still `running`, lease is not expired, and `attempt_count` equals the worker's claimed attempt. If the check fails, roll back and stop: a reclaimed worker must not write.

#### Collection terminal status rules

| Condition | Run status | Notes |
| --- | --- | --- |
| All planned references/pages processed; at least usable data or a valid empty result; no blocking failures. | `succeeded` | Empty valid feed is still succeeded if the source returned valid data. |
| Some accepted/usable output was committed, but one or more pages/references failed, were rejected, timed out, or model calls stopped by budget/cost. | `partial` | Accepted rows remain; failed pages do not become current. Old catalog stays. |
| No usable accepted output and a failure/timeout/invalid source prevented completion. | `failed` or `timed_out` | Use safe `error_code`; do not create fake empty current updates. |
| Permission suspended/revoked or operator cancellation detected mid-run. | `cancelled` | Stop writes; apply DC3.3 removal/hide rules. |
| Worker lost lease and was reclaimed. | Not terminal by old worker | Old worker stops. New attempt owns the run or leaves it for recovery. |

### 4.3 Generation workflow

```mermaid
flowchart TD
    A[Event generation/requested] --> B[Step: load request, preferences, request-retailer rows]
    B --> C{Request already terminal/cancelled?}
    C -- yes --> Z[Exit]
    C -- no --> D[Parallel branch per retailer with unique step IDs]
    D --> E{Branch state}
    E -- using fresh catalog --> F[Mark using_fresh_catalog, data_as_of]
    E -- unavailable/skipped --> G[Mark branch unavailable/skipped with safe reason]
    E -- waiting_for_collection --> H[Loop: read run status, lease, request-retailer row]
    H --> I{Run terminal?}
    I -- succeeded/partial with usable data --> J[Mark collected, link run/data_as_of]
    I -- failed/timeout/cancelled/blocked --> K[Mark branch unavailable/failed; preserve old catalog]
    I -- queued/running --> L{Lease expired / event missing?}
    L -- yes --> M[Emit recovery event for same run; no duplicate run]
    L -- no --> N[Optional wake on finished event; durable sleep 5s/10s/20s/30s]
    M --> N
    N --> H
    I -- wait deadline exceeded --> O[Mark branch failed/timeout; do not block other branches]
    F --> P[All branches settled]
    G --> P
    J --> P
    K --> P
    O --> P
    P --> Q[Step: select accepted current permission-allowed deals, rank, build warnings]
    Q --> R[Step: finalize request completed/partial/failed]
```

#### Durable boundaries and behavior

1. `load-request` — verify ownership/status, read saved preference snapshot, request-retailer rows, linked runs, source/authorization, and location. Return if already terminal or cancelled.
2. **Per-retailer branches** — use unique step IDs containing `retailerId` and iteration (for example `retailer:<id>:check:<n>`). Branches run independently and catch their own errors; one branch error must not reject the whole function. If the platform cannot run dynamic parallel steps reliably, use one child workflow/function per `(requestId, retailerId)` and let the parent/finalizer reconcile from the database; the same state rules apply.
3. **Waiting loop** — the database row is the source of truth. Every check reads run status and lease:
   - Terminal `succeeded`/`partial` with usable current data → branch `collected`. Partial run still marks branch collected for its usable scope, with warning for failed scope.
   - Terminal `failed`/`timed_out`/`cancelled` or blocked → branch `failed` or `unavailable`; old catalog is not treated as fresh.
   - Queued/running with valid lease → wait with durable `step.sleep` (proposed 5s, then 10s, then up to 30s). Do not busy-loop in one function.
   - Queued with no event or running with expired lease → emit **one** recovery event per observed lease/run state, keyed deterministically; do not insert another run. Continue waiting up to branch deadline.
   - Deadline exceeded → mark only this branch failed/timeout (`collection_timeout`), with a safe reason.
   - Optional `catalog/collection.finished` may wake the branch early, but the branch still checks the database after any wake; lost early events cannot cause a stuck request.
4. `finalize-generation` — only after all branches settle. Re-read branch outcomes and usable catalog rows. Apply preferences/ranking, check accepted/current/permission/location filters, compute request status and warnings, and write terminal fields in one transaction. Do not trust stale in-memory branch data for final display.
5. **Save/preview** — a preview can be returned from the request scope. Saving creates the immutable snapshot separately (DC3.2/DC3.5) with one collection per request. Inngest retry must not create duplicate previews or snapshots.

#### Request-retailer status mapping

| Situation | Request-retailer `status` | Request effect |
| --- | --- | --- |
| Fresh catalog reused | `using_fresh_catalog` | Usable branch. |
| Active/queued run attached | `waiting_for_collection` | Wait; then `collected` or failure. |
| Run succeeds/partial with usable data | `collected` | Usable branch; partial warning if scope incomplete. |
| Permission blocked/no source/unsupported retailer | `unavailable` (or `skipped` for out-of-scope) | Not usable; store a safe reason. No run created. |
| Collection failed/timed out with no usable fresh data | `failed` (or `unavailable` with `stale_data` when only stale catalog remains) | Not usable as verified data; other branches continue. |
| Stale-only fallback if owner later approves it | `collected` with stale warning only under explicit policy | Not verified savings; default is withheld. |

### 4.4 Retry, timeout, and recovery rules

| Control | Proposed rule |
| --- | --- |
| Inngest function retries | Bounded function/step retries for transient errors (proposed 2 retries). Use non-retriable errors for permission blocks, access-control challenges, invalid source after one attempt, cost stops, and permanent 4xx. Do not retry a whole collection from page 1; completed durable steps are skipped. |
| Retrieval retries | Follow DC3.4/DC3.5: at most 3 retrieval attempts for transient network/5xx/429 (honor `Retry-After`); 429 backoff; never retry permission/access-control/auth errors; model attempts at most 2 and only for transient same-model failures. Re-check permission, free price, and cost before every retry. |
| Lease/heartbeat | Default lease 5 minutes (existing constant). Every durable step renews before/after work and page batches renew between batches. Keep each step/batch safely under the lease; a step must not hold the lease past expiry without renewal. |
| Step timeout | Proposed: network requests per DC3.4 limits (API/feed 20s, PDF 60s, webpage/image 20s, model 60s). Page/batch step budget below 2 minutes; collection function total deadline 15 minutes; generation wait deadline 10 minutes. Set final values below actual Vercel/Inngest plan limits. |
| Timeout outcome | Request-level wait timeout marks only that branch failed/timed out. Collection function deadline marks run `timed_out` if no usable work or `partial` if some accepted work committed; losing lease does not write a terminal state from the old worker. |
| Lost lease recovery | New worker reclaims only after `lease_expires_at <= now`, increments `attempt_count`, and is fenced by that attempt. Old worker heartbeat/finalization/catalog writes return no rows and stop. |
| Event lost or failed emit | Run remains queued in PostgreSQL. A later on-demand request attaches and re-emits the deterministic start event. If an existing queued/running run has an expired lease, a redrive event asks a worker to reclaim it. No scheduled reaper. |
| Orphaned run with no further users | Run remains queued/running in the database until the next on-demand request or operator action. This is accepted because scheduled cleanup/recollection is not allowed; monitoring flags it. Do not silently create a second run. |
| Crash/retry while writing | Every write uses deterministic keys and the lease/attempt check in one transaction. Retry reloads existing rows; no duplicate artifacts/pages/attempts/candidates/catalog rows. |
| Generation function retry | Branch status updates and finalization are conditional/idempotent; retries re-read the database. A terminal request is returned unchanged. |

### 4.5 Job status reporting

The database is the status API source:

- `deal_generation_requests.status`: existing values `queued`, `waiting_for_catalog`, `processing`, `completed`, `partial`, `failed`, `cancelled` with existing terminal-time checks.
- `deal_generation_request_retailers.status`: existing values `pending`, `using_fresh_catalog`, `waiting_for_collection`, `collected`, `failed`, `skipped`, `unavailable`; DC3.2 adds location/source/authorization links and `unavailable_reason`.
- `catalog_collection_runs.status`: existing run statuses plus DC3.2 `error_code`, `next_attempt_at` hint, counts, timestamps. Do not expose raw error details or secrets to users.
- Polling request status with backoff is enough for the frontend (DC3.1). No real-time dependency.
- Do not store Inngest internal run IDs in catalog data as a requirement. Optional operational correlation IDs can be stored as bounded metadata if approved; this is an open decision.

---

## 5. Existing lease implementation and final V1 run coordination

### 5.1 What exists today

| Item | Current behavior | Consequence for final retailer-scoped V1 runs (DC3.8 D5) |
| --- | --- | --- |
| Partial unique index `catalog_collection_runs_one_active_per_retailer` | Unique `(retailer_id) WHERE status IN ('queued','running')`. | **Keep it.** V1 allows one active run per retailer, regardless of source or location. Do not replace it with source-scoped uniqueness. |
| `claimQueuedCollectionRun({ retailerId, ... })` | Transaction updates one queued run for retailer to `running`, sets `started_at=now`, `heartbeat_at=now`, `lease_expires_at=now+lease`. | Keep retailer scope. Add optional `runId` so an event worker cannot claim a different active run. Return `attempt_count`. |
| `reclaimExpiredCollectionRun({ retailerId, ... })` | Updates a running run for retailer with `lease_expires_at <= now`; sets heartbeat/lease and increments `attempt_count`; leaves `started_at`. | Keep retailer scope plus `runId`; require matching retailer and run; return the new `attempt_count` so the old worker is fenced. |
| `heartbeatCollectionRun({ runId, ... })` | Renews only `running` run with unexpired lease where `runId` matches. Does not check `attempt_count`. | Add `attemptCount` check. An old worker that was reclaimed must not renew or write with the same run ID. |
| `claimOrReclaimCollectionRun({ retailerId, ... })` | In one transaction tries queued claim, then expired running reclaim. | Keep retailer scope and require `runId` for event-driven workers; add attempt fencing. |
| Terminal transition helper | None in `src/db/collection-runs.js`. Existing schema requires `finished_at` for terminal status. | Add conditional `finishCollectionRun` by attempt; otherwise an old worker can overwrite a terminal run. |
| Running lease check (migration 0007) | `status='running'` requires non-null `started_at`, `heartbeat_at`, `lease_expires_at`, `heartbeat_at >= started_at`, `lease_expires_at > heartbeat_at`. | Keep. Heartbeat/finalize updates must satisfy it. Reclaim increments attempt and renews both times. |
| `trigger` check | Only `on_demand`. | Keep. No scheduled trigger. |
| Run idempotency key | Partial unique global `idempotency_key` where not null. | Optional. The retailer active-run index is the main run reuse guard; event/request keys must not block unrelated retailers. |

### 5.2 Required changes to helpers and constraints together

**Do not introduce a second lock** (no Redis lock, advisory lock, separate jobs table, or application mutex). Use the same run row, retailer partial unique index, lease, and attempt count consistently. V1 does not run multiple sources or multiple locations concurrently for one retailer.

| Change | Exact rule |
| --- | --- |
| Run schema | Add DC3.2 `source_id`, `authorization_id`, `source_type_snapshot`, `error_code`, `next_attempt_at`; add composite FK `(source_id, retailer_id)`; add run-location rows in the same transaction; keep existing status/timestamp/lease/count checks. One run selects one source. |
| Active uniqueness | **Keep** `catalog_collection_runs_one_active_per_retailer` on `(retailer_id) WHERE status IN ('queued','running')`. Do not create source-scoped active uniqueness in V1. Keep `(status, lease_expires_at)`, `(source_id, finished_at DESC)`, and other indexes. |
| Source selection | For a new run's retailer and location set, select one eligible source by approved priority whose authorization covers the source type and every run location. Record `source_id`/`authorization_id`. Never mix sources in one run and never switch source mid-run. Multiple approved sources are serialized by the retailer lock. |
| Claim queued | `claimQueuedCollectionRun(db, { retailerId, runId?, leaseDurationMs, now })`: update `queued` → `running` for that retailer (and run ID when supplied); set `started_at`, `heartbeat_at`, `lease_expires_at`; return the new run including `attempt_count`. Use a transaction. |
| Reclaim expired | `reclaimExpiredCollectionRun(db, { retailerId, runId, leaseDurationMs, now })`: only `running` + matching retailer/run + `lease_expires_at <= now`; set `heartbeat_at`, `lease_expires_at`, increment `attempt_count`, return run. Never reclaim an unexpired lease. |
| Combined helper | `claimOrReclaimCollectionRun` tries queued claim then reclaim in one transaction, retailer/run scoped. `runId` must be supplied for event-driven workers so they cannot claim or reclaim a different active run. |
| Heartbeat | `heartbeatCollectionRun(db, { runId, attemptCount, leaseDurationMs, now })`: update only where `id`, `status='running'`, `attempt_count = expected`, and `lease_expires_at > now`. Return `null` if zero rows → lease lost; worker stops. |
| Finish | `finishCollectionRun(db, { runId, attemptCount, status, errorCode, errorSummary, counts, now })`: conditional update where run is `running` and attempt matches; set terminal status, finished time, safe error info, counts. Zero rows → stale worker; stop without writing. |
| Catalog write fence | Every accepted catalog write transaction verifies the run row is `running`, lease is unexpired, and `attempt_count` equals the worker's attempt before writing. Use the same run row with a conditional update or row lock inside the transaction; this is not a second lock system. On failure, roll back all writes for that batch. |
| Permission checks | Before run creation and every durable step, call the DC3.3/DC3.8 D6 gate for the recorded source, authorization version, retailer, and every location/activity. The restricted DB permission function enforces current authorization and complete location coverage on run creation. A run with any uncovered location is rejected. |
| Run creation and location attach | In one transaction: verify eligibility and location scope; create the run with `source_id`/`authorization_id` and the complete location set through the restricted function. Catch the retailer active-unique conflict, select the active run, and attach. If the active run is `queued` and lacks the user's location, lock the run row, recheck status, and add that location through the restricted function only when the run source covers it and can serve it. The claim transaction takes the same row lock, so claim and location extension never interleave. If the active run is `running` and lacks the location, do not attach or insert; return `collection_busy_other_location`. Emit event only after commit. |
| Worker check | Worker reloads the run and checks `source_id`, `authorization_id`, retailer, and run locations before each durable step. The worker never changes source or adds a location to a running run. |
| No scheduled reaper | Do not add a recurring job to reclaim leases or finalize runs. An expired running run blocks a new run for that retailer; on-demand requests attach and emit a redrive event. The next worker reclaims via the helper only after expiry. |
| Event IDs | Initial collection event ID is deterministic per run. Recovery uses a new deterministic ID including the observed expired lease/attempt so the original event's dedupe key does not suppress recovery. Same event ID is safe for an emit retry before the event exists. |
| Inngest concurrency | Use function concurrency key `collection:<retailerId>` with limit 1 as a second guard, not as the correctness lock. Event payload may include `runId`, `retailerId`, `sourceId`, and location IDs. |

### 5.3 Lease fencing invariant

```text
A worker may write only if:
  run.id = claimed run
  AND run.retailer_id = worker.retailer_id
  AND run.source_id = worker.source_id
  AND run.authorization_id = worker.authorization_id
  AND every run location is covered by the current authorization
  AND run.status = 'running'
  AND run.attempt_count = worker.claimed_attempt
  AND run.lease_expires_at > now()

If any condition fails: stop. Do not heartbeat, finalize, or write catalog rows.
A new worker may claim only after claimQueued (queued) or lease_expires_at <= now() (running).
```

Why attempt fencing is required: `reclaimExpiredCollectionRun` keeps the same run ID and increments `attempt_count`. Without checking it in heartbeat/write/finalize, the old worker could still write after a new worker takes over. The attempt number is the lease epoch, not a second lock. The retailer partial unique index prevents a second active run for the same retailer from another source or location.

### 5.4 Migration and rollout considerations (design only)

No migration is created here. When the schema milestone is approved:

1. **Precheck existing rows.** Because no source is authorized and no live runs exist in production, the expected migration target is zero eligible production runs. If dev/staging rows exist, map each to an approved source only when the mapping is provable; otherwise archive/mark them as legacy diagnostics rather than inventing `source_id` or authorization.
2. **Expand.** Add nullable `source_id`, `authorization_id`, `source_type_snapshot`, and the run-location table; add required FKs, restricted functions, privilege revocations, and indexes. **Keep the existing retailer active-run unique index.** Do not enable runs until the restricted functions and helper code are deployed.
3. **Update code and invariant together.** Update retailer-scoped claim/reclaim/heartbeat/finish/write paths to add `runId`/attempt fencing, source/authorization/location checks, and catalog write fence. Keep the partial unique retailer index and `collection:<retailerId>` concurrency key in the same release. A helper claiming by source while the index blocks by retailer (or vice versa) is not a valid state.
4. **Contract.** After verification, set required columns `NOT NULL`, add final constraints/checks, keep `retailer_id` as the lock and provenance FK, and remove obsolete compatibility code. Keep `trigger IN ('on_demand')`.
5. **Deployment order without live collection:** a single approved maintenance release is preferred: migration → verify triggers/indexes → deploy worker/API code → enable no source until permission exists. If zero-downtime rollout is required later, use a two-phase compatibility path with the same retailer lock; never add a second lock.
6. **Verification tests (later milestone):** concurrent claim race, claim vs reclaim, expired vs unexpired lease, old worker heartbeat/finalize/write after reclaim, restricted permission function rejection and direct-insert denial, one active retailer run blocks a second source or location, queued-run location addition under row lock, concurrent queued-location addition vs worker claim race, running-run uncovered location rejection, terminal timestamp checks, queued-run attach, and redrive event idempotency.

---

## 6. Failure isolation, retry matrix, and partial results

### 6.1 Failure and retry matrix

Inngest retries only transient steps. The adapter/error class and database constraints decide permanent vs transient. A failure is recorded on the source/run/branch; it never becomes a paid fallback, alternate host, alternate model, or permission bypass.

| Failure | Detection | Retry policy | Run outcome | Generation branch | Catalog effect |
| --- | --- | --- | --- | --- | --- |
| **Permission block at request** | Gate finds no approved current authorization, source disabled, location outside scope, action flag false. | Never. No run created, no adapter call. | No run. | `unavailable` with safe reason (`permission_required`/`no_source`). Other retailers continue. | Nothing written. Current data hidden if permission was revoked. |
| **Permission expires/revokes mid-run** | Re-check at each durable step and inside catalog write transaction; operator suspend/revoke cancels active runs (DC3.3). | Never. | Existing run becomes `cancelled` (or operator-set terminal); worker stops. | Waiting branch resolves failed/unavailable; current source data hidden immediately. | No further writes. Apply DC3.3 hide/removal rules; old rows preserved only as permitted. |
| **Authentication failure** (`401`/`403` API auth, expired partner token, missing credential) | Adapter/source auth response; not a bot challenge. | No automatic retry until credential is fixed and source reactivated. Alert operator. | `failed` with `source_auth`, no partial fake success. | `failed`/unavailable; other branches continue. | Preserve last successful catalog as Stale (if permission allows); do not present stale as verified. |
| **Access-control challenge** (login/CAPTCHA/browser challenge) | Challenge page/redirect/status per DC3.4. | Never. Stop source. Alert operator. | `failed` with `access_control`; source circuit open for review. | `failed`/`unavailable`. | No write; preserve old catalog as stale/expired by normal read rules. |
| **HTTP 429 rate limited** | Status 429 and optional `Retry-After`. | Bounded: up to 3 retrieval attempts total; honor `Retry-After`/backoff, honor stricter agreement limit. Before every retry re-check permission and lease. | `partial` if prior accepted work exists; else `failed` with `rate_limited`. | `failed`/timeout if run ends without usable data. | Accepted earlier pages remain; failed fetch writes nothing; old catalog preserved. |
| **HTTP 5xx server error** | 5xx from allowed fetch endpoint. | Bounded: up to 3 transient retrieval attempts; backoff/jitter. | Same as 429; `transient_source`/`upstream_error`. | Same. | Same. |
| **Network timeout/TLS/DNS failure** | Request exceeds DC3.4 timeout or transport error. | Bounded transient retry (up to 3 retrieval; model up to 2 only when approved/free). | `partial` if usable work committed; else `timed_out`/`failed`. | `failed`/`unavailable` if no fresh data; other branches continue. | No incomplete row published; old catalog preserved. |
| **Invalid/corrupt/encrypted/oversize PDF or image** | Content sniff, magic bytes, parser/page validation, page/byte caps. | At most one fresh re-fetch only for suspected transient truncation; otherwise no retry. | `failed` (single artifact) or `partial` if another approved artifact/page succeeded; `invalid_source`/`size_limit`. | Branch failed/unavailable unless other usable data exists. | Quarantine artifact metadata per retention; no accepted rows from invalid file. |
| **Extraction failure** | Parser/model error, schema-invalid output, unreadable page, timeout. | Transient transport failure may use bounded same-model retry per DC3.4; schema/invalid output no blind retry. | `partial` if any accepted pages/candidates; `failed` if none. Record attempt/error code. | Waiting branch resolves from run outcome. | Failed page/candidate withheld; accepted pages remain; no model fallback. |
| **Validation failure** | DC3.5 field/deal evidence/date/price rule. | No automatic retry to “fix” facts; re-extraction needs a new attempt/candidate and evidence. | A run can still be `succeeded`/`partial`; counts include rejected/unverified. | Branch may be collected with fewer or zero matching deals; no invented deal. | Candidate `unverified`/`rejected`; no catalog write; only accepted rows published. |
| **Database conflict** | Unique violation on retry (23505), deadlock/serialization retry (40001/40P01), active-run insert race. | Unique: reload existing row and continue; deadlock/serialization: bounded transaction retry with fresh read; no blind retry of business validation. | Run continues; if retries exhaust, `failed`/`partial` with `db_conflict`. | Continue waiting/read terminal outcome. | No duplicate rows; transaction rollback leaves old catalog unchanged. |
| **Lost lease / reclaimed run** | Heartbeat, finalize, or catalog-write fence finds no matching running/attempt/unexpired lease. | Old worker stops immediately; no retry with old attempt. New worker may reclaim after expiry. | Old worker writes no terminal state. New attempt resumes idempotently or run remains for recovery. | Waiting branch polls database; deadline handles prolonged outage. | No stale-worker writes; unique keys avoid duplicates. |
| **Run timeout** | Collection function deadline or Inngest step timeout; lease may still be valid but deadline reached. | No new work after deadline; finish conditional on lease ownership. | `timed_out` if no accepted work, `partial` if accepted work exists. | Branch timeout/unavailable; other branches continue. | Preserve accepted batches; old catalog preserved. |
| **Model cost stop** | Non-zero price, usage cost > 0, missing/unverified cost, model mismatch, paid route. | Never retry model call; stop all model calls in run/source. Deterministic work may continue. Alert/reconcile. | `partial` if accepted deterministic pages exist; else `failed` with cost/model code. | Branch may use accepted data only; no paid fallback. | No model output accepted after cost stop; no paid charge fallback. |
| **Generation branch failure** | Exception/status timeout in one retailer loop. | Branch catches error; function retry re-reads DB; do not fail other branches. | Not applicable. | Mark only that branch failed/unavailable; final request `partial`/`failed`. | Catalog unchanged. |

### 6.2 Preserve the last successful catalog

- A failed, partial, timed-out, blocked, or cost-stopped run **never deletes** old listings, observations, promotions, candidates, or artifacts. It inserts nothing that pretends to be a complete current refresh.
- Accepted batches/pages from a `partial` run may append new observations/promotions with run provenance. Old valid offers remain until superseded by lifecycle rules and read-time expiry; they are not rewritten.
- Freshness state for the source/location becomes Stale/Partially available when refresh fails or TTL passes. Old data remains for history/diagnostics and permission-permitted reads; it is not shown as verified current savings by default.
- Promotion expiration is independent. A Fresh source can contain expired promotions; read queries exclude them. A failed refresh does not extend `valid_until` or reset `observed_at`/`data_as_of`.
- A partial collection must not mark every page/location/retailer fresh. Only the scope with accepted data is usable; failed scope stays stale/unavailable and warns the user.
- One retailer/source/page failing never prevents another from collecting, writing accepted rows, or appearing in a partial generation. Model/OCR failure affects only the pages that need that method; deterministic feeds/text pages continue if approved and already within limits.

### 6.3 Partial-result behavior

| Case | User-visible behavior | Internal state |
| --- | --- | --- |
| Some selected retailers usable, one unavailable/failed/stale. | Return usable retailers' deals; set request `partial`; show safe warning for the failed retailer. Never invent prices or fill from stale data as verified. | Request-retailer rows show mixed usable/failed/unavailable; data_as_of per usable branch. |
| All selected retailers usable. | `completed`; show current verified deals and normal warnings for zero category matches. | All branches `using_fresh_catalog` or `collected`. |
| No selected retailer usable. | `failed`; show safe reason and retry guidance. Keep old catalog history. | All branches failed/unavailable; request failure summary. |
| Usable retailer has zero deals after preferences/filters. | That branch is still usable; request can be `completed` (or `partial` if another branch failed) with zero items for it. | Branch `collected`/`using_fresh_catalog`, `item_count = 0`; do not recollect solely for no category match. |
| Collection run partial (some pages accepted). | Show accepted current deals from available pages/locations with warning that the source was partial. | Run `partial`; freshness partially available; failed pages/candidates withheld. |
| Model extraction fails on some pages. | Show deterministic/other accepted pages; failed pages withheld; no paid model fallback. | Attempts failed/rejected; run partial/failed; cost stop recorded. |
| Stale catalog after failed refresh. | Default: no verified stale deal in generated collection; branch unavailable with `stale_data`; last successful data preserved and labeled stale in catalog/history. Optional flagged-stale fallback is open decision 2. | Last successful run remains linked to stale rows; failed run records error; read-time freshness computes Stale. |
| Permission revoked during generation. | Remove/hide affected retailer branch immediately; request can finish `partial` from other retailers. | Current permission gate blocks reads/writes; apply DC3.3 removal; snapshots follow removal policy. |
| Saved snapshot from an earlier request. | Snapshot does not change on later failure/expiration; UI labels saved date/validity and does not imply today's price. | Immutable snapshot rows; provenance retained; revocation removal explicit. |

---

## 7. Cost, rate, and concurrency controls

### 7.1 Control table

All values are configurable within authorization and platform limits. Stricter agreement limits win. Exact values are open decisions unless already fixed by DC3.4.

| Control | Proposed rule / fixed limit | Enforcement |
| --- | --- | --- |
| Per-retailer concurrency | **One active queued/running run per retailer** (fixed; DC3.8 D5). One run selects one source and explicit locations. | Partial unique `(retailer_id)` + retailer-scoped lease claim with row lock and attempt fence; Inngest key `collection:<retailerId>` limit 1 as second guard. |
| Global collection concurrency | Proposed 2–3 collection functions at once across sources. | Inngest function concurrency; does not grant a DB lock. |
| Per-user generation | Limit 1 active generation per user or per request key; request endpoint rate limit (for example 5 requests/minute/user proposed). | Existing `(user_id, idempotency_key)` unique, request checks, API rate limit; Inngest `generation:<requestId>` limit 1. |
| Per-source request rate | Sequential requests; honor agreement limits and `Retry-After`. Proposed default minimum spacing 2 seconds per source unless agreement allows faster; DC2.1 harness used 4-second spacing. | Shared HTTP rate limiter per source/host; no parallel fetches within a run by default. |
| Retrieval retry attempts | At most 3 attempts per request/reference for transient network/5xx/429; no retry for permission/access-control/auth/cost errors. | Error-class policy + Inngest step retries; count attempts. |
| Model retry attempts | At most 2 attempts per page/model for transient network/429/5xx only; no retry on schema/refusal/cost/model mismatch. | DC3.4 boundary; model registry max attempts; cost preflight before every retry. |
| Model rate/concurrency | One in-flight model call per source/run; honor OpenRouter limits; proposed minimum spacing 4 seconds and per-run call cap. | Model gateway wrapper; no parallel page-model calls; per-run budget counter. |
| Maximum page count | Proposed per-run cap 20 pages (configurable per source; lower if agreement requires); stop with explicit error/partial when exceeded. | Adapter/page manifest check before rendering/extraction. |
| Maximum records/candidates | Proposed cap 500 candidates/page and 2,000 accepted candidates/run; cap model extraction page count separately (for example 8 model pages/run proposed). | Shared extraction/validation counters; stop/partial with `limit_exceeded`. |
| Maximum artifact sizes (DC3.4 fixed) | API/feed **10 MB**, PDF **25 MB**, HTML **3 MB**, image **10 MB**; max **3 redirects**; timeouts **20s API/feed/webpage/image, 60s PDF**. | Shared HTTP helper; content sniff after fetch; reject/partial with safe error. |
| Model request budget | Free-only policy: public catalog zero price for all endpoints; exact model ID; `provider.allow_fallbacks = false`; zero max paid cost. | Preflight before every call; stop if any non-zero/missing price, model mismatch, `usage.cost` non-zero/missing, or cost unverified. |
| Model cost stop | Any charge suspicion, non-zero/unverified cost, paid route, model mismatch, or budget exhausted stops all model calls for the run/source. No automatic paid fallback, no silent model switch, no paid OCR/PDF engine. | Shared gateway wrapper + run circuit state; alert operator; deterministic pages may continue. |
| Source circuit breaker | Derived from recent terminal run outcomes (see 7.2). | Read-time/request-time check plus per-run guard. No scheduled probe. |
| Lease duration | Default 5 minutes (existing constant). Every step/page batch renews; keep step work below lease minus safety margin. | Run lease helper + step design; proposed open adjustment. |
| Step/function timeouts | Keep each network call under DC3.4 limits; proposed collection deadline 15 min, generation deadline 10 min. | Inngest step/function timeouts and deadline checks; finalize conditional on lease ownership. |
| Queue/backlog | Only active/queued rows created by user demand; no prewarming, no recurring jobs. | On-demand API checks active run; attaches/reuses. |

### 7.2 Circuit breakers without a new table

No source-health table is proposed for V1. Derive breaker state from existing run/extraction records, using indexes on `(source_id, status, finished_at)` and attempt metadata:

- **Open/permanent until operator fix:** recent run ended with `access_control`, `source_auth`, `permission_blocked`, or model cost/route failure. Refuse new collection/model calls for that source until operator fixes the cause and records the action. Permission gate itself is always the authority and blocks earlier.
- **Open for cooldown (proposed):** last 3 completed runs within 15 minutes ended with `rate_limited`, `transient_network`, `invalid_source`, or timeout, or repeated 429/5xx. Refuse new collection for the cooldown (for example 10 minutes). After cooldown, the next on-demand request may attempt one half-open run; success closes, failure reopens.
- **Closed:** otherwise. A successful run resets transient failure count by latest-success ordering.
- **No scheduled probe:** half-open only happens when a user request needs collection after cooldown. If no user demand exists, no calls happen.
- **Model breaker:** model cost/mismatch or repeated model unavailability opens only model calls for that source/run; deterministic extraction and other sources stay available. Never fall back to a paid model.
- Breaker state must never be cached as permanent truth outside the database/run history; if an operator fixes a credential/source, the next request sees the updated state and succeeds.

Thresholds and cooldowns are proposed/open decisions. Deriving them from run history works without schema changes; a dedicated operator health table can be considered later.

### 7.3 Cost stop and budget invariants

1. Check permission and budget before beginning an extraction page.
2. Before every model call/retry, verify public free pricing, exact approved model, `allow_fallbacks = false`, prompt/schema approval, and remaining page/call/token budget.
3. After every call, verify response model equality and numeric zero cost; independently check generation cost when available. Any charge/non-zero/missing/unverified cost stops further model calls for the run/source and alerts.
4. A stop never changes to another model, paid route, paid OCR/PDF service, or hidden fallback. It records a safe error and lets already accepted deterministic work finish or stand as partial.
5. Budgets are per run/source and per user request rate; one user cannot force repeated expensive work by spamming Generate.

---

## 8. Monitoring requirements

No dashboard or alert integration is implemented here. Monitoring uses run/attempt/request fields and structured logs. No raw flyer content, tokens, prompts, or secrets in logs.

### 8.1 Required signals

| Area | Signals / fields | Suggested alert (proposed) |
| --- | --- | --- |
| Collection runs | Run ID, source ID, location IDs, attempt count, status, duration, error code, retries, lease reclaims, queued age, oldest running age. | Run failed repeatedly; queued/running older than deadline; lease reclaimed more than once; stuck `running` past lease with no active request. |
| Lease health | Heartbeat age, lease expiry, attempt mismatch/stale-worker stops, reclaim count. | Heartbeat missing near expiry; multiple attempted writes rejected; repeated reclaims. |
| Freshness | Current source state (Fresh/Stale/Expired/Unavailable/Partially available), age since last successful retrieval, TTL remaining, stale/expired count per source/location. | Source stale beyond TTL after user demand; no successful run within expected window; high partial rate. |
| Permissions | Permission-block counts, access-control/auth failures, revocation/suspension events, source disabled state. | Any access-control challenge or auth failure; permission blocked where source expected active; expired authorization/review due. |
| Retrieval/processing | Artifact bytes, fetch latency, HTTP status, retry count, page count, invalid source count, size/page limit hits. | Repeated 429/5xx/timeouts; invalid-source spike; limit hits per source. |
| Extraction/models | Extraction attempts by method/status/error, latency, tokens, reported cost, `cost_verified`, model mismatch, cost stop count, model fallback attempt (must be zero). | **Any** model cost > 0/unverified/missing, model mismatch, paid-route detection, budget exceeded. |
| Validation/catalog | Accepted/pending/unverified/rejected counts, validation error codes, duplicate conflicts, match candidate backlog, catalog write false/fence failures. | Rejected/unverified spike; duplicate conflict spike; accepted count drops to zero unexpectedly. |
| Generation | Request status, branch statuses, durations, wait time, timeout count, partial reasons (`permission`, `collection_failed`, `stale_data`), item counts, save failures. | Partial/failed rate spike; wait timeout spike; all selected retailers failing; repeated user rate-limit hits. |
| Cost/abuse | Model calls/run, deterministic vs model pages, per-user generation rate, per-source request budget. | Model call count above cap; a user hitting rate limits repeatedly. |

### 8.2 Logging and correlation

- Structured logs include `request_id`, `retailer_id`, `source_id`, `location_id`, `run_id`, `attempt_count`, `artifact_id`, `page_id`, `extraction_attempt_id`, `error_code`, `event_id`, and safe status. Never log secrets, auth headers, raw PDF/HTML/JSON, full prompts, or raw model output.
- Emit one summary log per terminal run/branch/finalization and one alert-worthy log for cost/security/permission stops. Use stable error codes from DC3.4/DC3.5.
- Operator runbook needs: block/unblock source, fix credential, reconcile OpenRouter activity for `cost_verified = false`, inspect stuck run/lease, cancel/terminalize under approved operator path, redrive queued run, verify freshness state and removal profile. No scheduled job is added for these actions.

---

## 9. Approved requirements and proposed choices

| Item | Status |
| --- | --- |
| Vercel Node.js functions + Neon PostgreSQL + Drizzle + Inngest; Inngest coordinates, database is source of truth. | **Approved architecture** |
| On-demand collection only; no scheduled collection, recurring jobs, prewarming, or cron reaper. | **Approved requirement** |
| Shared catalog reuse; attach to active retailer run; one active run per retailer; no per-user retailer fetch. | **Approved requirement (DC3.8 D5)** |
| Permission gate is current at every stage/read; revocation/expiry hides immediately; old catalog preserved with correct freshness. | **Approved requirement** |
| Fresh retrieval does not validate every promotion; read-time expiry/conditions remain required. | **Approved requirement** |
| One retailer failure must not block others; partial results and warnings; no stale data presented as verified current savings. | **Approved requirement** |
| Existing lease helpers + partial unique index remain the only collection lock; no second locking system. | **Approved requirement** |
| No paid model fallback or silent model switch; cost stop conditions. | **Approved requirement** |
| Event names/payload shapes, poll-with-sleep generation wait, per-retailer parallel branches, step boundaries, TTL defaults, retry/lease/timeout/budget values, breaker thresholds, stale fallback default. | **Proposed rule** |
| Keep retailer-scoped active uniqueness and helpers; add source/authorization/location checks and attempt fencing (DC3.8 D5). | **Required implementation dependency** |

---

## 10. Open decisions

1. **Freshness TTL per source:** set `catalog_fresh_for_minutes` / `freshness_override_minutes` for Mariano's API/feed, Garden Fresh PDF, and Jewel-Osco feed. Proposal: 15 minutes API/feed, 6 hours PDF, 60 minutes webpage/image, overridden by agreements. No source is live until these values are approved.
2. **Stale fallback display:** when refresh fails and old data remains within publication dates, should Generate My Deals withhold the stale retailer (`unavailable`, `stale_data`) or include clearly labeled stale items with no verified savings? Proposal: withhold from verified generation by default; keep stale catalog for history/labeled reads.
3. **Freshness of partial runs:** should a partial run with some accepted pages extend source freshness for the accepted scope only, as proposed, or keep the whole source stale until a complete run? Need owner approval of per-scope freshness semantics.
4. **Global concurrency cap:** confirm 2–3 collection functions and function/plan timeout limits; set collection/generation deadlines. Proposal: collection 15 min, generation 10 min, per-step/batch below 2 min, lease 5 min.
5. **Generation wait transport:** confirm durable sleep polling with optional `catalog/collection.finished` wake-up versus event-only waits. Proposal: polling/database truth to avoid lost early events.
6. **Per-source budgets and limits:** confirm max pages (proposal 20/run), candidates/page (500), candidates/run (2,000), model pages/run (8), model spacing (4 s), request spacing (2 s), retries (retrieval 3/model 2). Agreement limits always win.
7. **Per-user generation rate limit:** choose endpoint rate and active-request cap (proposal 5/min/user and one active generation per user/request).
8. **Circuit breaker thresholds/reset:** approve recent-failure windows/cooldowns and whether a source-health table is later needed. V1 derives state from run history; no scheduled probes.
9. **Queued/running orphan policy:** if no user request arrives, a queued/running run can remain until next demand or operator action. Confirm this is acceptable under the no-scheduled-jobs rule and define the operator cleanup/redrive command.
10. **Redrive attempt limits:** how many reclaim/redrive attempts are allowed for one run before requiring operator intervention? Proposal: bounded, for example 3 attempts, then stop and alert to prevent infinite crash loops.
11. **Request cancellation:** existing status `cancelled` exists, but no cancel API is designed here. Decide whether users can cancel waiting requests and how that stops child work for shared runs (shared run should continue for other requests).
12. **Snapshot/save timing:** confirm preview result lives only in request scope and save creates the immutable snapshot only after finalization; no server preview table is added. Existing cache/cleanup policy for old previews must be decided.
13. **Inngest correlation IDs/monitoring:** decide whether to store Inngest run/event IDs as bounded metadata for operations and which alerting tool/pager is approved. Keep secrets/raw data out of payloads/logs.
14. **Model wake vs deterministic continuation:** when a model cost stop occurs, confirm deterministic approved pages continue processing while all model calls stop for the source/run.
15. **Retention/cleanup of old runs/artifacts:** DC3.2 suggests run retention; no scheduled cleanup is allowed now. Define operator-approved cleanup/archival and make sure referenced runs/rows are never deleted.

---

## 11. Files reviewed and no-implementation statement

### 11.1 Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md`
- `docs/architecture/dc3.2-database-data-model.md`
- `docs/architecture/dc3.3-source-authorization-design.md`
- `docs/architecture/dc3.4-collection-extraction-architecture.md`
- `docs/architecture/dc3.5-validation-normalization.md`
- `src/db/collection-runs.js`
- `src/db/schema/collections.js`, `src/db/schema/generation.js`, `src/db/schema/catalog.js`
- `drizzle/0003_collection_runs.sql`, `drizzle/0005_deal_generation.sql`, `drizzle/0007_hardening.sql`
- `src/deals/dealGenerationService.js`, `src/deals/dealPricing.js`
- `package.json`

### 11.2 No implementation

No Inngest functions, API routes, database migrations, schema changes, validation code, live collection, dependency, deployment, commit, or push was made. No tests were run because this is a design document only. Changes remain uncommitted for owner review.

