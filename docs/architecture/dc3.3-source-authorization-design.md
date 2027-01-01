# DC3.3 — Source Authorization and Permission Registry Design

**Status:** Design proposal for owner review. No database schema, migration, application code, CLI script, endpoint, dashboard, deployment, commit, or push was made.

**Date:** 2027-01-01

**Scope:** Operational permission system for retailer sources in the initial scope: Mariano's, Garden Fresh Market, and Jewel-Osco. Sam's Club is excluded. Walmart and Target are out of scope.

**Labels:**

- **Approved requirement** — set by `AGENTS.md`, the DC3.1/DC3.2 direction, or explicit owner scope.
- **Proposed choice** — recommended operational design that needs owner approval.
- **Open decision** — needs an owner or legal answer before implementation.

This document is not legal advice.

---

## 1. Basis and current state

### 1.1 Inputs

- `AGENTS.md` — rights-first collection, no bypass, shared catalog, no fabrication, approved stack.
- `docs/architecture/dc3.1-data-collection-architecture.md` — permission dimensions, backend gates, provenance, revocation behavior.
- `docs/architecture/dc3.2-database-data-model.md` — `retailer_sources`, `source_authorizations`, location scope, artifacts, extraction records, and collection runs.
- DC1 and DC2.1 research — retailer terms, source formats, and permission questions.

### 1.2 Current registry state

**No production source is approved.**

| Retailer | Candidate source type | Current permission state | Notes |
| --- | --- | --- | --- |
| Mariano's | Kroger partner API or official feed | Pending — no written approval | Weekly ad is dynamic and store-specific. Public terms prohibit automated collection and commercial reuse. |
| Garden Fresh Market | Permitted PDF, or a better authorized feed if offered | Pending — no written approval | Best first request. Public PDF access is not permission. |
| Jewel-Osco | Albertsons partner feed or written agreement | Pending — no written approval | Interactive weekly ad is store-specific. Public terms prohibit scraping and commercial use. |
| Sam's Club | None | Excluded | No source row is planned. Do not collect. |
| Walmart, Target | None | Out of scope | Retain old research only. Do not enable old paths. |

All source rows start disabled. All authorization scope flags start `false`. No adapter is live. No real flyer data has been collected or scored.

### 1.3 Existing schema baseline and one gap

DC3.2 provides the right tables for permission records, scoped locations, processors, retention, display flags, and run links. This design uses them without changing the schema.

**Gap found during this design:** DC3.2 keeps authorization versions, but it has no append-only audit event table for status changes. `updated_at` only records the last change. It does not record who suspended or revoked a version, when, why, or which fields changed. A version row can keep old scope values, but a status change from `approved` to `revoked` overwrites the previous status on that row.

**Required before live permission changes:** an append-only `source_authorization_events` table (proposed in section 9) or an equivalent immutable audit store. This is a schema change for a later milestone. No migration is created here.

---

## 2. Permission model and lifecycle

### 2.1 Two-layer model

The system separates two questions:

1. **Legal permission:** `source_authorizations` — what written permission allows, for which version, locations, processors, retention, and uses.
2. **Operational state:** `retailer_sources` — whether an approved source is enabled and ready to run.

A source is eligible only when **both** layers pass. An approved authorization does not automatically enable a source. An enabled source flag does not grant permission.

**Effective eligibility rule (proposed):**

```text
eligible =
  source.is_enabled = true
  AND source.status = 'active'
  AND source.retailer_id is in the approved in-scope retailer list
  AND an authorization exists for source.id with:
      status = 'approved'
      superseded_at IS NULL
      effective_at <= now()
      (expires_at IS NULL OR expires_at > now())
      (review_due_at IS NULL OR review_due_at > now())
  AND every requested action has its explicit scope flag
  AND every requested location is in source_authorization_locations
  AND the requested adapter/source_type matches source.source_type
```

`excluded` is never eligible. There is no fallback to a public page, another method, a third-party copy, or a cached source when a check fails.

### 2.2 Authorization statuses

These are values of `source_authorizations.status` from DC3.2.

| Status | Meaning | New collection | Current catalog display | Saved snapshots and exports | Exit paths |
| --- | --- | --- | --- | --- | --- |
| `pending` | Source registered or a new version is under review. No permission yet. | Blocked | Not shown as current | No new snapshots or exports | `approved` after full approval and activation; `revoked` if denied or withdrawn; `excluded` if not pursued. |
| `approved` | Written permission is valid and active for the stated scope. | Allowed only for scoped actions and locations | Allowed only for scoped display and commercial flags | Allowed only with the matching flags and current authorization | `suspended`, `expired`, `revoked`, or superseded by a newer approved version. |
| `suspended` | Temporary stop while permission still exists. No new work. | Blocked | Hidden by default | Hidden or blocked by default; no new saves/exports | Back to `approved` if evidence and scope did not change and permission is still valid; otherwise new version. Also `expired` or `revoked`. |
| `expired` | `expires_at` passed, or required review is overdue and not renewed. | Blocked | Hidden | Allowed only if the written agreement explicitly permits post-term retention or display; otherwise removal/redaction | Terminal for this version. Renewal creates a new version. |
| `revoked` | Owner, retailer, or legal authority ended permission, or permission was withdrawn. | Blocked immediately | Hidden immediately | Blocked for new work; existing snapshots and exports follow the removal profile | Terminal. Re-approval requires a new version, new evidence, and owner review. |
| `excluded` | Owner/legal decision not to pursue or use this source. | Blocked | Not shown as current | Existing data handled by removal profile; normally no data exists | Terminal unless owner explicitly opens a new evaluation and new version. |

**Operational source status (`retailer_sources.status`):** `pending` → `active` only after approval and activation; `suspended`; `blocked` for access-control or operational stops; `retired` for permanent removal. `is_enabled` must be `false` for every state except an eligible `active` source. A blocked adapter or circuit breaker is not a permission change, but it also stops retrieval.

### 2.3 Lifecycle diagram

```mermaid
stateDiagram-v2
    [*] --> pending: register source (disabled, all flags false)
    pending --> approved: owner approves written evidence + activates
    pending --> revoked: permission denied or withdrawn
    pending --> excluded: owner/legal excludes source

    approved --> suspended: temporary stop
    suspended --> approved: reinstate same version\n(no scope/evidence change, still valid)
    suspended --> revoked: revoke
    approved --> expired: expires_at or review_due passes
    suspended --> expired: time passes
    approved --> revoked: revoke or retailer ends permission
    expired --> pending: renewal creates new version
    revoked --> pending: re-approval creates new version
    excluded --> pending: owner reopens with new version

    approved --> [*]: source retired after approval ends
    excluded --> [*]
```

**Note on version changes:** the diagram shows the lifecycle of one authorization version. Renewal or any scope/evidence change creates a new `pending` version. When the new version is approved, the old version is marked superseded in the same transaction. A new version never edits the old version's scope or evidence.

### 2.4 Transition rules

| Transition | Who / trigger | Required checks | Effect |
| --- | --- | --- | --- |
| Create source `pending` | Operator registers a candidate. | Retailer is in scope; source type is supported; source is disabled; all flags false. | No collection. Audit event. |
| `pending` → `approved` | Owner runs approval command. | Evidence complete; legal scope mapped to flags; effective date; expiry/review date; locations exist; at least one executable use; pipeline profile passes if source will be enabled. | Status approved. Source stays disabled until activation. Audit event. |
| Approval → activation | Owner runs activation command. | Current approved authorization; source enabled only after pipeline profile check; adapter exists; locations active; no excluded retailer. | `retailer_sources.is_enabled = true`, `status = 'active'`. Audit event. |
| `approved` → `suspended` | Owner/operator suspends. | Reason required; source disabled and active runs cancelled. | Immediate stop. Existing data hidden by default. Audit event. |
| `suspended` → `approved` | Owner reinstates same version. | Evidence unchanged; still effective; not expired; review not overdue; no scope change; source activation check. | Re-enable source only after explicit activation. Audit event. |
| `approved`/`suspended` → `expired` | Time gate; operator marks expired. | `now() >= expires_at` or review overdue. Gate blocks even before status update. | Source disabled; current data hidden. Audit event when status is recorded. |
| `approved`/`suspended`/`pending` → `revoked` | Owner/legal/retailer request. | Reason, effective time, removal profile. | Immediate block, cancel active runs, hide data, start takedown. Audit event. |
| `pending`/`approved` → `excluded` | Owner/legal decision. | Reason. | Source disabled; no collection. Audit event. |
| New version for scope/evidence change or renewal | Operator drafts; owner approves. | Full review of new evidence and scope. | New row `pending`; on approval old row gets `superseded_at`; old version stays in history. Audit events. |

### 2.5 Same version vs new version

**Proposed rule:** create a new version for any change to evidence, scope flags, allowed processors, locations, retention, attribution, disclaimer, or removal terms. Only these lifecycle changes may update an existing row: `status`, `superseded_at`, `updated_at`. Suspension and reinstatement may stay on the same version only when no scope or evidence changed and the version is still valid.

Revocation, expiry, and exclusion are terminal for that version. Reactivation after them requires a new version and a new approval.

---

## 3. Evidence required before approval

### 3.1 What counts as evidence

**Accepted evidence types:**

- A signed written agreement or license from the retailer or its authorized parent company.
- A partner contract or written partner-program terms issued to Grocery Bunny.
- Written consent from an authorized representative, clearly naming Grocery Bunny and the permitted uses.
- Another written instrument reviewed by the owner/legal reviewer and classified as `other`.

**Not evidence:**

- A public webpage, PDF link, or login-free access.
- `robots.txt` or a permissive crawl rule.
- A generic website terms page that does not grant Grocery Bunny rights.
- A consumer account, loyalty membership, affiliate link, or API key by itself.
- A third-party vendor's claim of authorization without written proof.
- A screenshot, verbal statement, or internal assumption.

### 3.2 Minimum approval evidence record

Before a version can become `approved`, the record must contain:

1. **Identity:** retailer/banner, source ID, source type, adapter key, and covered store/location IDs.
2. **Written instrument:** `evidence_type`, `evidence_reference`, optional document SHA-256, and the restricted location where the original file is stored. The full legal document is not stored in the database or repository.
3. **Approver:** named owner/legal approver (`approved_by`), approval date, and a short review attestation.
4. **Dates:** `effective_at`, optional `expires_at`, and `review_due_at`. An approved row cannot have a review date in the past.
5. **Explicit scope flags:** every allowed action must be set to `true` from the written text. Anything not granted stays `false`. Silence is denial.
6. **Locations:** one row per covered store in `source_authorization_locations`. No location means no approval for a run.
7. **AI processors:** if AI is allowed, `allowed_ai_processors` lists exact approved processor identifiers. An empty list means no AI.
8. **Retention:** if raw or page-image storage is allowed, a positive retention period is required. If price history is allowed, the retention period or explicit no-fixed-period note must be recorded.
9. **Commercial and display terms:** commercial display, public display, comparison, images, conditions text, saved snapshots, and exports must each be explicitly allowed or denied.
10. **Attribution and removal:** required attribution/disclaimer text and removal instructions, translated into an executable removal profile before activation.
11. **No contradictions:** an approved scope must not claim a right that the written evidence does not support. For example, AI processing cannot be true when the contract names no third-party processor or forbids model training/retention.

### 3.3 Pipeline profile check

A source can have legal approval for only part of the pipeline. That does not make it runnable.

**Proposed V1 rule:** before `is_enabled = true`, the owner must select a supported pipeline profile and confirm that the approved flags cover every stage in that profile.

| Profile | Required flags (minimum) |
| --- | --- |
| Structured catalog with history and display | Retrieval/on-demand; derived storage; price history; commercial display; conditions text. Add comparison/snapshots/exports only if those features will use the source. |
| Document/PDF extraction with vision | All structured requirements plus temporary storage, rendering, AI processing with an allowed processor; OCR if used; raw/page retention rules. |
| Document/PDF extraction without AI | Temporary storage, rendering, text extraction; derived storage; price history; commercial display. |
| Current-only display (future, not V1) | Retrieval and display only. Not supported on the current append-only catalog tables; source stays disabled until a separate storage design is approved. |

If the flags do not cover a profile, the authorization may be recorded as approved for the limited rights it has, but the source must stay disabled. Do not weaken the pipeline or drop required safeguards to force activation.

### 3.4 Restrictions must be executable

Every restriction that affects behavior must map to a structured field in `source_authorizations` or a related row. Free-text fields (`evidence_notes`, `restrictions_notes`, `removal_instructions`) are context for operators. They are **never** read by the authorization gate to decide whether an action is allowed.

| Written restriction | Executable field or record | Backend check |
| --- | --- | --- |
| "May retrieve on demand, not on a schedule" | `retrieval_allowed`, `on_demand_allowed`, `automated_retrieval_allowed` | On-demand worker requires both retrieval and on-demand flags. No scheduled trigger exists in V1. |
| "Only these two stores" | `source_authorization_locations` rows | Run location set must be a subset. |
| "May render but may not send pages to a model" | `rendering_allowed = true`, `ai_processing_allowed = false`, empty processor list | Vision step is refused. Deterministic parsing may continue if allowed. |
| "Only provider X may process page images" | `ai_processing_allowed = true`, exact processor ID in `allowed_ai_processors` | AI step requires exact match plus production model approval. |
| "Keep raw files for no more than 24 hours" | `raw_storage_allowed = true`, `raw_retention_hours = 24` | Storage step sets expiry and deletion job. |
| "No historical price storage" | `price_history_allowed = false` | Catalog/history insert is refused; source cannot use the V1 history profile. |
| "No comparison with other retailers" | `cross_retailer_comparison_allowed = false` | Comparison query excludes source; source may still display alone if allowed. |
| "No saved snapshots" | `saved_snapshot_allowed = false` | Save operation excludes/refuses this retailer; warn user. |
| "No images" | `image_display_allowed = false` | API omits image URLs and uses placeholder if allowed. |
| "Must show this disclaimer" | `attribution_text`, `disclaimer_text` | Snapshot and API include the text; activation fails if missing when required. |
| "Delete data when agreement ends" | Removal profile selected at approval/revocation plus `removal_instructions` | Takedown workflow applies profile; free text alone does not enforce it. |

**Processor identifiers (proposed):** use a stable string that includes gateway and exact model route, for example `openrouter:particle-ai/particle-1:free`. This makes a model change a scope change that needs a new authorization version. A separate production model approval is still required. If the owner prefers provider-level identifiers, that is an open decision, but the gate must still check both provider and approved model.

---

## 4. Versioning and history

### 4.1 Creating a version

1. Determine whether the change is lifecycle-only or a scope/evidence change.
2. For a scope/evidence change, create a new row with `version = previous.version + 1`, `status = 'pending'`, `supersedes_authorization_id = previous.id`, and copied scope only as a draft for review. Every copied flag must be re-checked against the new written evidence; never copy flags as approved automatically.
3. Insert location rows for the new version. Do not reuse old location rows as proof of coverage.
4. Review the diff from the previous version. Record any added or removed rights.
5. Approve the new version with a fresh approver attestation and evidence check. In the same transaction:
   - Set the old version `superseded_at = now()`.
   - Keep the old version's scope and evidence unchanged.
   - Make the new version the single current approved row (`status = 'approved'`, `superseded_at = null`).
   - Ensure `retailer_sources.is_enabled` stays false until the explicit activation step.
6. If the new version removes a right, immediately hide or restrict the affected data under the new scope. Do not wait for a cache or next run.

### 4.2 Approval immutability

**Proposed rule:** once an authorization row leaves `pending`, its scope flags, evidence fields, dates, and location rows are immutable. Only `status`, `superseded_at`, and `updated_at` may change for lifecycle transitions. A database trigger should enforce this.

Changing a flag, processor list, retention period, location, attribution, or evidence requires a new version. This prevents silent rights expansion and keeps old runs tied to the exact scope that covered them.

### 4.3 Retention of versions

- Keep all authorization versions, location rows, and evidence references permanently for audit.
- Do not delete an old version because a run or snapshot references it. FKs from runs/artifacts/snapshots use `RESTRICT` or `SET NULL` as defined in DC3.2; the authorization row stays.
- Revoked and expired versions remain visible to the owner/operator in status queries, not to end users.
- Legal evidence files live in a restricted store outside the repository and database. Keep them for the period required by the agreement and legal policy. The database keeps the reference, hash, and notes.

---

## 5. Permission scope matrix

### 5.1 Action-to-field matrix

| Action / right | Authorization field or related record | Backend gate location | If false or missing |
| --- | --- | --- | --- |
| Discover and retrieve | `retrieval_allowed`, `on_demand_allowed`, `automated_retrieval_allowed`, source type, adapter endpoint allowlist | Before adapter call and before run creation | No network request; mark request `unavailable` / `permission_required`. |
| Use source method | `retailer_sources.source_type`, `adapter_key` | Adapter selection | Reject method; do not substitute another method. |
| Cover store | `source_authorization_locations` | Run creation, request-retailer resolution, display query | Reject location; no listing/offer for uncovered store. |
| Temporary storage/processing | `temporary_storage_allowed` | Raw handler | No temp storage; abort. |
| Render PDF/pages | `rendering_allowed` | PDF renderer | No rendering; document path stops. |
| Extract text layer | `text_extraction_allowed` | Text parser | No text extraction; document path stops. |
| OCR | `ocr_allowed` | OCR step | No OCR; do not substitute paid OCR or another service. |
| AI processing | `ai_processing_allowed`, exact `allowed_ai_processors` entry, production model approval | Before model request and retry | No model call. No silent model or provider fallback. |
| Keep raw source bytes | `raw_storage_allowed`, `raw_retention_hours` | Raw artifact storage | Ephemeral processing only, or abort if temp storage not allowed. |
| Keep page images | `page_image_retention_hours` and storage mode | Page image storage | Delete after run or keep ephemeral only. |
| Store extracted catalog data | `derived_storage_allowed` | Ingestion/persistence transaction | Reject persistence; do not keep derived catalog rows. |
| Store regular-price and promotion history | `price_history_allowed`, `price_history_retention_days` | Observation/promotion insert | Reject history writes; source cannot use V1 append-only profile. |
| Display current deals | Current approved authorization + `commercial_display_allowed`; `public_display_allowed` for signed-out users | Every catalog read API and display query | Hide source; return no deals. |
| Compare across retailers | `cross_retailer_comparison_allowed` | Comparison query | Exclude source from comparison. |
| Show images | `image_display_allowed`, `image_hotlink_allowed`, `image_cache_allowed` | API serialization, media path | Omit image URL or show allowed placeholder; no cache/hotlink. |
| Show conditions text | `conditions_text_allowed` | API/snapshot serialization | Withhold the offer or omit the restricted text only if the permission allows display without it; default withhold. |
| Save snapshot | `saved_snapshot_allowed`, current approved authorization | Save transaction and snapshot item creation | Exclude retailer from saved collection; warn user. |
| Export | `export_allowed`, `saved_snapshot_allowed`, display rights | Export generation | Block export of that source. |
| Attribution / disclaimer | `attribution_text`, `disclaimer_text` | API and snapshot rendering; activation check | Activation fails if required text is missing; never show unlabeled content. |

### 5.2 Candidate scope posture

No candidate has permission. The table below shows the kind of scope each source would need. It is **not** a claim that any retailer agreed.

| Retailer / likely source | Method and locations | Processing | Storage / history | Display / comparison | Key unresolved scope |
| --- | --- | --- | --- | --- | --- |
| Mariano's — Kroger partner API/feed | Official API or partner feed; specific Mariano's stores | Deterministic mapping preferred; AI usually unnecessary | Catalog and history only if partner contract allows; raw payload retention likely none | Commercial display, comparison, snapshots, exports need written grant | Mariano's coverage in Kroger contract; store IDs; caching/history/comparison rights. |
| Garden Fresh — weekly PDF or feed | Permitted PDF; Buffalo Grove and Mundelein as covered | Rendering and text extraction; AI only if allowed by name | Raw retention hours, page image retention, derived catalog and history | Commercial display, comparison, snapshots, exports, images | Written PDF permission; whether AI processing is allowed; retention; store-only items. |
| Jewel-Osco — Albertsons partner feed | Authorized partner feed or API; selected stores | Structured extraction preferred | Contract-specific history/retention | Commercial display, comparison, snapshots, exports | Whether a partner feed exists; store scope; all reuse rights. |

Never copy one retailer's flags to another retailer or source. A Kroger contract does not authorize Jewel-Osco or Garden Fresh. A PDF permission does not authorize AI processing, history, or comparison.

---

---

## 6. Backend enforcement requirements

### 6.1 One permission gate

**Final V1 boundary decision (DC3.8 D6):** this gate is the authoritative permission boundary. Add one server-side authorization module that every backend path uses. It exposes a small action-based function and never returns `true` unless every required check passes. The required operation list and revocation/narrowing behavior are in DC3.8 section 2.6; do not duplicate a second gate or rely on UI state.

```text
authorize({ sourceId, authorizationId?, locationIds, action, provider?, modelId?, now? })
  -> { allowed: true, authorizationId, version }
  | { allowed: false, code, userMessage }
```

Suggested action names: `retrieve`, `render`, `extract_text`, `ocr`, `ai_process`, `store_raw`, `store_page_image`, `store_catalog`, `store_history`, `display_signed_in`, `display_public`, `compare`, `show_image`, `show_conditions`, `save_snapshot`, `export`.

Rules:

- Load the source and current authorization from the database at check time. Do not trust a flag passed by the browser, adapter, workflow event, or cached object.
- Require `status = 'approved'`, `superseded_at IS NULL`, `effective_at <= now()`, `expires_at IS NULL OR expires_at > now()`, and `review_due_at IS NULL OR review_due_at > now()`.
- Check the specific action flag plus all prerequisites. For example, `ai_process` requires `ai_processing_allowed`, the exact processor identifier in `allowed_ai_processors`, temporary storage/processing flags as needed, and separate production model approval.
- Check location membership for every location in the request. Do not allow a run that covers one approved store and one unapproved store.
- Check source type and adapter endpoint against the source record. Never select a different method because the approved method failed.
- Return a stable reason code such as `permission_pending`, `permission_expired`, `permission_revoked`, `scope_not_allowed`, `location_not_allowed`, `processor_not_allowed`, or `model_not_approved`. Do not expose internal notes or evidence.
- Fail closed on database errors or missing rows. A timeout is a denial, not an approval.
- Free-text notes are never inputs to the decision. The decision uses only structured columns, location rows, and the approved processor list.

### 6.2 Checks by stage

| Stage | Required checks before work |
| --- | --- |
| User generation request | User session; retailer in scope; location active; source current authorized; display/commercial flags for the requested feature. If not, mark request-retailer `unavailable` with reason; do not create a run. |
| Queue run and insert run locations | Current approved authorization; source enabled/active; every location covered; run insert trigger; active run unique index. |
| Worker claim and every step | Re-check the current authorization and action flags. If status changed since queueing, abort and mark run failed/cancelled. |
| Adapter discovery and retrieval | `retrieve` plus on-demand/automated flags; source method matches. |
| Raw handling | `store_raw` if keeping bytes; otherwise temporary storage flag. Set retention from authorization, never from adapter defaults. |
| PDF rendering, text extraction, OCR | `render`, `extract_text`, `ocr` as used. Do not fall back to OCR or AI when the flag is false. |
| AI model request and retry | `ai_process` with exact processor ID; production model approval; free-route zero-cost guard; no paid fallback. Re-check before each retry. |
| Catalog persistence | `store_catalog` and `store_history` as applicable; run still active and not cancelled. |
| Catalog read/display API | Current authorization with `commercial_display_allowed`; `public_display_allowed` for signed-out users; `conditions_text_allowed`; image flags; current validity and location. |
| Comparison | `cross_retailer_comparison_allowed` and display rights for every retailer in the comparison. If one fails, exclude it; do not show the row as a verified cross-retailer comparison. |
| Saved collection save | `saved_snapshot_allowed` and display rights at save time. Copy attribution/disclaimer and authorization version. |
| Saved collection read or export | User ownership; `export_allowed` for exports; current status rules for revoked/expired data; removal profile. A saved snapshot is historical, not current price evidence. |

### 6.3 Run provenance vs current permission

- A run, artifact, observation, promotion, and snapshot keep the historical `authorization_id` that allowed them. This is provenance. It never grants new permission.
- Execution checks **current** authorization at every stage. A run authorized last week cannot continue after suspension, expiry, or revocation.
- Display checks **current** authorization. Old approved rows do not keep a source visible after expiry or revocation.
- On revocation or suspension, the operator action marks active runs `cancelled` with `finished_at`. Workers check run status and current authorization before writing. The shared persistence function must reject writes for a cancelled run or inactive authorization; a worker cannot write a final page after the stop.
- Do not cache permission decisions in memory, CDN, or workflow events. If a future performance need requires caching, use a very short-lived cache tied to authorization version and audit invalidation; V1 should query the database directly.

### 6.4 Database and application together

- **Application gate:** primary readable rule for every stage and API. One shared module; unit tests for each action and fail-closed case.
- **Database guard:** the restricted run-creation and queued-location functions from DC3.2/DC3.8 block unauthorized collection even if a caller forgets the gate. They create the run and its location set together, lock the parent run for queued additions, and check current approved authorization and complete location scope. Direct inserts into the run and run-location tables are revoked from the runtime role. Candidate/catalog writes are tied to a valid run and should check that the run is not cancelled and the authorization is still active.
- **Runtime database role:** cannot approve, edit evidence, or change authorization rows. It may only read current permission data and write operational rows allowed by the workflow. Permission changes use a separate operator role/command.
- **Display query:** joins current source/authorization status in the same query that returns deals. Do not filter after loading or rely on the frontend to hide a source.
- **No bypass flags:** no `DEALS_SOURCE=live`, debug route, admin query parameter, or adapter option can skip the gate. There is no public permission-management endpoint and no admin dashboard.

---

## 7. Approval, suspension, and revocation workflows

### 7.1 Approval and activation workflow

1. **Register or confirm source.** Operator confirms retailer is in scope and source type is supported. Source is `pending`, `is_enabled = false`; all flags are `false`.
2. **Store evidence.** Put the written agreement in the restricted legal store. Record its reference, optional hash, and evidence type. Do not commit it to the repository or store the full file in the database.
3. **Translate scope.** Read the agreement and fill only the rights it grants. Record locations, processors, retention, display, comparison, snapshots, exports, attribution, disclaimer, and removal terms. Anything unclear stays `false` and becomes an open question for the retailer.
4. **Draft a version.** Create a new `pending` version (or initial version 1) with `effective_at`, optional `expires_at`, and `review_due_at`. Validate that an approved pipeline profile can be met if activation is intended.
5. **Review.** Operator and owner review a clear diff: what rights are added, removed, or unchanged; covered locations; allowed processors; retention; evidence reference/hash. Check that the scope matches the written words.
6. **Approve.** Owner runs the approve command with explicit source slug, version number, approval confirmation, and attestation that the evidence supports the scope. The transaction writes the audit event. The source remains disabled.
7. **Activate.** Separately run the activation command. It re-checks approved status, dates, locations, supported profile, adapter existence, and in-scope retailer. Only then set `retailer_sources.is_enabled = true` and `status = 'active'`. Write an audit event.
8. **Verify.** Query the eligibility view and confirm the source is the only intended active one. A first run should be limited to approved locations and reviewed by an operator before users depend on it.

**Why approval and activation are separate:** a paperwork approval should not turn on network collection by accident. Activation is a second explicit act with operational checks.

### 7.2 Suspension and reinstatement

1. **Suspend:** owner/operator runs suspend with source slug, reason, and confirmation. In one transaction: set authorization `status = 'suspended'`; disable source (`is_enabled = false`, `status = 'suspended'`); cancel queued/running runs for that source; write audit event.
2. **Immediate effect:** all backend checks fail for retrieval, processing, and current display. Existing data is hidden by default. Workers abort at the next check.
3. **Reinstate:** only if evidence and scope did not change and the authorization is still effective and not past review/expiry. Run reinstate, then activation. Source remains disabled until activation. Audit both steps.
4. If scope or evidence changed, create a new version instead. A suspended old version stays suspended in history.

### 7.3 Expiry

- **Automatic time gate:** every authorization check compares `now()` with `effective_at`, `expires_at`, and `review_due_at`. The gate blocks immediately when a date passes. Do not depend on a scheduled job to enforce expiry.
- **Status recording:** an operator or later maintenance job can set `status = 'expired'` and disable the source. Record an audit event; do not change old scope fields.
- **Review overdue:** treat `review_due_at` passing like expiry for collection and current display. The owner must review and create a new version before renaming/approving renewal.
- **Data:** current display hides the source. Saved snapshots follow the agreement's post-term retention rule. If the agreement does not allow retention, start the removal workflow.
- **Renewal:** create a new version, review evidence and scope again, approve it, and activate. Do not extend an expired row by editing its date.

### 7.4 Revocation workflow

**Owner or legal revocation is immediate.**

1. Operator runs revoke with source slug, authorization version if needed, reason, effective time (`now` for urgent), and removal profile. If a retailer asks for immediate takedown, no dry-run delay is required; the command still requires explicit slug confirmation and reason.
2. In one transaction:
   - Set authorization `status = 'revoked'`, set `superseded_at` if needed to remove it from current eligibility.
   - Set source `is_enabled = false`, `status = 'suspended'` or `retired` per operator choice (retained for history).
   - Cancel queued/running runs for that source and set `finished_at`. Workers must abort and cannot write after cancellation.
   - Record an audit event with reason and removal profile.
3. Current catalog reads immediately hide the source because the display query requires current approved authorization.
4. Execute the removal profile (section 7.5): delete raw objects/page images/model output per retention; purge staging candidates where required; hide or redact saved snapshots and block exports; handle catalog/history under the agreed deletion/retention terms.
5. Verify: run an operator check that no active runs exist, no raw object remains past its required deletion time, current display returns no source data, and snapshots follow the profile. Record completion audit event.
6. Keep permission history, audit events, and minimal compliance records. Do not delete evidence references needed for legal proof unless counsel directs it.

### 7.5 Takedown, deletion, and redaction

**Proposed removal profiles (need owner approval):** because DC3.2 currently stores removal terms as free text, the operator selects a controlled profile at approval and at revocation. The choice and reason go in the audit event. A future schema revision should store the default profile on the authorization row so the choice is not manual-only.

| Profile | Raw files/images/model output | Catalog and history | Saved snapshots | Exports and display |
| --- | --- | --- | --- | --- |
| `hide_current` | Delete when retention ends; stop new collection | Hide from current display; keep history if agreement allows | Keep as historical, hide current labels | Block new exports; existing downloads remain |
| `hide_redact_snapshots` | Same as above | Hide current; retain/redact history per agreement | Hide or replace restricted fields/labels; keep minimum audit reference | Block new exports; downloaded copies cannot be recalled |
| `purge_derived` | Delete raw/page/model objects now unless legal hold; clear keys | Remove or redact listings/prices/promotions under controlled admin procedure; keep required accounting records | Delete or redact affected items | Hide source; block exports |
| `full_takedown` | Delete all retained raw/page/model files and pointers; clear candidate evidence where allowed | Delete/redact derived catalog rows, keep minimal audit/legal hold | Delete/redact saved snapshots | Hide source everywhere; record limitation for already-downloaded exports |

**Data class actions:**

- **Raw artifacts, page images, raw model output:** delete objects and clear storage keys/pointers when retention allows. Metadata (hash, URL, timestamps) may stay with run history if not restricted; if the agreement requires metadata deletion, remove those fields or rows under a controlled procedure while keeping the audit event.
- **Rejected/unverified candidates:** delete staging rows after the required short retention; never display them anyway.
- **Catalog observations and promotions:** current display hides via the permission join. True deletion conflicts with append-only history guards. Do not bypass triggers from the runtime role. If the agreement requires deletion, use an owner-approved administrative procedure with an audit trail, or redact restricted display fields. Document what cannot be deleted immediately.
- **Listings and canonical products:** deactivate or redact. Canonical products may be shared with other retailers; do not remove a canonical product because one source revoked. Remove the source-specific listing or clear restricted fields.
- **Saved snapshots:** hide/redact or delete per profile. Keep the minimum ownership/provenance record if required for audit. An immutable snapshot trigger needs an approved administrative exception or a redaction path; design this before production.
- **Exports already downloaded:** server-side files/exports are blocked and deleted/redacted where stored. Copies already downloaded by users cannot be recalled. State this limit in the agreement/process.
- **Backups:** Neon and object-storage backups may retain data until backup expiry. Record backup retention in the takedown plan. Do not promise instant removal from backups. If legal requires faster deletion, a separate backup strategy is needed.
- **Permission and audit records:** retain authorization history, evidence references, and audit events permanently unless legal directs otherwise. These are not retailer marketing data, but they may contain commercially sensitive notes; restrict access.

---

## 8. Operator workflow and CLI vs migration

### 8.1 Evaluation

| Criterion | Reviewed CLI/operator script | Reviewed database migration |
| --- | --- | --- |
| Reviewability | Script is reviewed once; each change is a typed command with explicit arguments and audit diff. | Each permission change is a SQL file; reviewable but mixes schema tooling with legal records. |
| Emergency suspension/revocation | Fast single command; can run locally or through a controlled ops shell. | Slow: needs a new migration, review, and deployment path. Bad for immediate takedown. |
| Accidental activation risk | Can require dry-run, source slug confirmation, separate approval/activation, environment guard. | A migration may run automatically in a deployment pipeline; easy to enable a source unintentionally. |
| Audit | Can write a structured audit event in the same transaction with actor, reason, evidence hash, profile. | Migration history records SQL applied, not owner reason or full domain audit; status updates on one row still need event records. |
| Evidence handling | Can verify hash/reference without printing evidence; defaults fail closed. | SQL files may contain sensitive contract references and are stored in git history. |
| Repeatability / drift | Typed commands are deterministic and testable; risk is script bugs. | Reproducible schema changes, but permission state and evidence are data, not schema. |
| Credentials | Operator uses a separate restricted role; no general app privileges. | Migrations use direct owner/migration credentials, often broader than needed. |
| Rollback | Can restore prior state through a new version/command; history is preserved. | Migration rollback can be complex; "down" migrations risk deleting history. |

**Recommendation:** use a **reviewed CLI/operator script** for approvals, activation, suspension, reinstatement, revocation, expiry recording, and exclusion. Use reviewed migrations only for schema changes and one-time fixed seed data such as in-scope retailers and pending disabled sources. Do not use ad-hoc SQL or a migration for routine permission changes.

The CLI is not implemented in DC3.3. It should live in reviewed repository code (for example under `scripts/ops/` later), run manually by the owner/operator with a dedicated operator database role, and call restricted database functions or parameterized transactions. It must not be exposed as an HTTP endpoint or admin dashboard.

### 8.2 Proposed operator commands

The exact interface is a future implementation detail. A safe shape would be:

| Command | Purpose | Safeguards |
| --- | --- | --- |
| `source-auth status <source-slug>` | Show current version, status, scope, locations, eligibility, and recent audit events. | Read-only; no secrets or evidence file contents. |
| `source-auth draft <source-slug> --from <version>` | Create a pending new version with explicit scope/locations/evidence inputs. | Refuses to copy flags as approved; validates evidence fields; no activation. |
| `source-auth diff <source-slug> <version-a> <version-b>` | Show rights, locations, processors, retention, and evidence differences. | Read-only. |
| `source-auth approve <source-slug> --version N --evidence-hash <hash> --confirm <source-slug>` | Approve a pending version after review; keep source disabled. | Explicit slug/version; checks evidence reference; writes audit in same transaction; fails if evidence/review missing. |
| `source-auth activate <source-slug> --version N --confirm <source-slug>` | Enable an already approved source after pipeline profile checks. | Re-checks approved status, dates, locations, adapter, in-scope retailer; separate from approval. |
| `source-auth suspend <source-slug> --reason <code> --confirm <source-slug>` | Stop collection and hide current data. | Cancels active runs; writes audit; fast. |
| `source-auth reinstate <source-slug> --version N --confirm <source-slug>` | Return suspended approved version to approved status; source still needs activation. | Refuses if scope/evidence changed, expired, review overdue; writes audit. |
| `source-auth revoke <source-slug> --reason <code> --profile <profile> --confirm <source-slug>` | Revoke immediately, cancel runs, hide current data, start takedown. | Explicit slug/profile/reason; writes audit; no arbitrary SQL; supports urgent execution. |
| `source-auth exclude <source-slug> --reason <code> --confirm <source-slug>` | Mark source excluded and disabled. | Explicit confirmation; no deletion of history. |
| `source-auth expire-mark <source-slug> --version N` | Record expired status when dates have passed. | Refuses future expiry; gate already blocks by time. |
| `source-auth verify <source-slug>` | Check no active run, eligibility state, current display policy, raw retention state, audit continuity. | Read-only; reports failures. |

**No command should accept raw SQL or a free-form JSON patch from the shell.** Use typed options, validate with the same schema as DC3.2, and reject unknown flags. Keep secrets out of command arguments and logs.

### 8.3 Operator controls

- Use a dedicated operator database role with execute rights on permission functions and read/write access only to registry/audit tables. The application runtime role cannot call approval/activation/revocation functions.
- Run from a secure operator environment with a dedicated database URL. Do not put the operator credential in Vercel app environment variables.
- Require explicit source slug, version number, and confirmation phrase for changes. No `--all`, no bulk approval, no implicit source creation during activation.
- Support `--dry-run` for draft/approve/activate/revoke planning. For an urgent revocation, dry-run is optional; explicit slug confirmation and audit are mandatory.
- Print a readable diff of scope, locations, processors, retention, and dates for approval review. Print no evidence document contents and no secrets.
- Check the target environment label (local, development, production) before writing. Refuse production commands unless an explicit production flag/environment is present.
- Make each command idempotent where safe; repeat returns the current state with an audit event or clear no-op. Never partially write an authorization change without its audit event.
- Fail closed if the audit insert fails, evidence hash does not match, source is out of scope, or the database role is not the operator role.
- Store evidence outside git and outside the database. The CLI reads only a reference/path in the restricted evidence store; it does not copy the contract into logs or the repository.

### 8.4 Initial registry bootstrap

1. Use a reviewed migration/seed (later milestone) to set the in-scope retailers and add source rows as `pending`, `is_enabled = false`, `status = 'pending'`, with all scope flags absent or false.
2. Do not use the bootstrap migration to approve anything. Do not add an approved authorization row. All candidate sources stay blocked.
3. Register locations when confirmed. Until the location policy is decided, no source is activatable.
4. Use the operator CLI for every later permission change.

---

## 9. Audit and evidence handling

### 9.1 Audit gap and proposed event store

DC3.2 has no append-only audit event table. **Required before live permission changes:** add a `source_authorization_events` table, or an equivalent immutable audit store, in a future schema milestone.

Proposed event fields:

| Field | Type / note |
| --- | --- |
| `id` | `uuid` PK. |
| `occurred_at` | `timestamptz` not null, default now. |
| `actor_type`, `actor_id` | Operator/owner/system identifier; never a password or secret. |
| `action` | Stable code: `source_created`, `version_created`, `approved`, `activated`, `approval_denied`, `suspended`, `reinstated`, `expired_marked`, `revoked`, `excluded`, `takedown_started`, `takedown_step`, `takedown_completed`, `verification_failed`, `activation_refused`. |
| `source_id`, `authorization_id` | FKs; nullable only for source creation. |
| `from_status`, `to_status` | Authorization or source status before/after. |
| `changed_fields` | Bounded JSONB list of changed scope keys and old/new values. No evidence document contents, no raw retailer data, no secrets. |
| `reason_code`, `reason_text` | Short operator reason; internal only. |
| `evidence_reference`, `evidence_sha256` | Reference/hash snapshot for approval events. |
| `removal_profile` | Selected profile for revocation/takedown events. |
| `command_version`, `git_commit` | Which CLI/script version ran the change. |
| `trace_id` | Operator command or request trace ID. |

**Rules:** append-only trigger rejects UPDATE/DELETE by application/operator roles; only migrations/owner may adjust under explicit legal retention process. The application runtime role has no access. Audit is retained permanently. A failed audit write rolls back the permission change.

### 9.2 What gets audited

- Every source registration, version creation, approval, activation, suspension, reinstatement, revocation, exclusion, expiry marking, and supersession.
- Every refused activation and failed evidence check.
- Every takedown step: run cancellation, raw object deletion, pointer clearing, snapshot redaction/deletion, catalog hide/redaction, verification result.
- Every read or export of evidence references by an operator if the evidence store supports access logging.
- Routine denied user requests need not create audit events; they use request-retailer failure reasons and normal logs. Log repeated operator gate failures or attempted bypasses.

### 9.3 Evidence handling

- Keep contracts and written consents in a restricted legal store with encryption, access control, and backup. Do not store them in git, the repository, the app database, or user-visible logs.
- The database stores only the evidence type, reference, optional SHA-256, notes, approver, dates, and scope.
- The operator CLI verifies the evidence file hash before approval when a file is available. It never prints the agreement text or embeds it in an audit event.
- Keep approval history even after the agreement ends. If legal requires deleting evidence files, keep the reference/hash and an audit note of the deletion.

---

## 10. Security considerations and accidental activation prevention

| Risk | Control |
| --- | --- |
| Source accidentally enabled | All flags and `is_enabled` default false; bootstrap seeds only pending disabled sources; no bulk activation; explicit slug/version confirmation; separate approval and activation; restricted DB function blocks run creation; no deploy-time enable step. |
| Wrong retailer or source enabled | Confirmation must match the source slug and retailer; CLI displays retailer, source type, and covered locations; activation checks adapter and in-scope retailer. |
| Rights copied across retailers | Each source has its own authorization version; no template approval; no inherited flags. New versions start from evidence review, not copy-as-approved. |
| Free-text note treated as permission | Gate reads only structured flags, location rows, processor IDs, and retention fields. Notes are display-only for operators. |
| Evasion via another adapter or endpoint | Adapter selection and endpoint allowlist must match `source_type` and config; no fallback to a public page or alternate method on failure. |
| Permission change while job is running | Current authorization is re-checked at every stage; revocation/suspension cancels active runs; persistence rejects writes for cancelled runs; workers fail closed. |
| Expiry ignored because status row is stale | Every check compares dates to `now()`; read queries require current approved authorization; expiry does not depend on a cron job. |
| Public or signed-out display without commercial right | Display query requires `commercial_display_allowed`; public reads also require `public_display_allowed`. |
| AI model or paid fallback without rights | `ai_processing_allowed` and exact processor list are checked before every request/retry; model approval is separate; paid fallback is forbidden. |
| Operator credential compromise | Dedicated operator role, secure environment, no app access to authorization functions, audit of actions, least privilege; consider MFA on operator workstation/SSO. |
| Audit tampering | Append-only event table/trigger; runtime/operator roles cannot update/delete; legal evidence store access logging. |
| Evidence leak | Evidence files outside repo/database; logs/audits contain only references/hashes; restrict operator reads. |
| SQL injection or command abuse | Typed CLI arguments; parameterized queries; no arbitrary SQL or JSON patch; reject unknown flags; no secrets in args/logs. |
| Revocation race | Revocation transaction marks auth revoked, source disabled, and active runs cancelled; database guard checks run/auth at write; display query sees committed change immediately. |
| Backup retention conflicts | Document backup expiry; do not promise immediate deletion from backups; owner/legal must approve any stronger requirement. |
| Single-person error | Proposed two-step approval/activation and dry-run diff. A second reviewer for approvals is an open decision. |

**No permission cache in V1.** A cache would make revocation and expiry depend on invalidation. Query the small registry tables at each gate. If latency later requires caching, use a short TTL tied to authorization version and test revocation invalidation; do not add it now.

---

## 11. Approved requirements and proposed choices

| Item | Status |
| --- | --- |
| Default deny; public access and robots.txt are not permission. | **Approved requirement** |
| No production source is currently approved. | **Approved requirement / current fact** |
| Initial candidates are Mariano's, Garden Fresh, and Jewel-Osco; Sam's Club excluded; Walmart and Target out of scope. | **Approved requirement** |
| Each retailer/source needs its own scope; retrieval does not imply AI, history, comparison, commercial display, snapshots, or exports. | **Approved requirement** |
| No public permission-management endpoints or admin dashboard. | **Approved requirement** |
| Preserve authorization history. | **Approved requirement** |
| No bypass; fail closed; no paid AI fallback without approval. | **Approved requirement** |
| Permission changes via reviewed CLI/operator script, not routine migrations. | **Proposed choice** |
| Separate approve and activate steps; source disabled until activation. | **Proposed choice** |
| New version for any scope/evidence/location/processor/retention change; lifecycle fields only on same row. | **Proposed choice** |
| Suspension/reinstatement may use the same version when nothing else changed. | **Proposed choice** |
| Processor IDs include gateway and exact model route; separate model approval still required. | **Proposed choice** |
| Removal profile selected at approval/revocation; append-only `source_authorization_events` table required. | **Proposed choice / schema gap** |
| No permission cache in V1. | **Proposed choice** |
| Pipeline profile must pass before activation; partial approvals stay disabled. | **Proposed choice** |

---

## 12. Open decisions

1. **Audit table approval:** add `source_authorization_events` (or equivalent) before any live permission change. Who designs and reviews that schema update?
2. **Removal profile storage:** store a default removal profile on the authorization row, or keep operator-selected profile in the audit event? Current schema has free-text `removal_instructions` only.
3. **Processor identifier format:** provider-level or exact gateway/model route? The proposal uses exact route so model changes require a new version. Confirm with the chosen AI procurement path.
4. **Evidence storage:** where are signed agreements stored, who can access them, and what backup retention applies?
5. **Dual control:** does one owner approve and activate, or must a second reviewer approve? A solo owner may need a documented self-review checklist and evidence hash confirmation.
6. **Review dates:** what maximum review interval applies to each source type? No source should have an open-ended approval without a review date unless the owner explicitly accepts that risk.
7. **Expiry display:** default hides current data immediately. Confirm if any agreement allows a last-known-price display with a stale label after expiry. The proposal says hide.
8. **Takedown and backups:** confirm acceptable backup retention and what happens to saved snapshots and downloaded exports. Immediate physical deletion from backups is not guaranteed.
9. **Catalog deletion vs hiding:** confirm whether revoked source history may remain hidden in the shared catalog for audit, or must be physically deleted/redacted. This affects append-only guards and future admin procedures.
10. **Excluded status for out-of-scope retailers:** Sam's Club has no source row. Confirm whether Sam's/Target/Walmart need explicit `excluded` records for audit, or simply inactive retailer rows.
11. **Exact source rows to pre-register:** Mariano's API/feed, Garden Fresh PDF/feed, Jewel-Osco partner feed. Confirm slugs and adapter keys before the seed/migration milestone.
12. **Operator identity:** which named operator(s) can run approval, activation, suspension, and revocation? How is operator access authenticated and logged?

---

## 13. Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md`
- `docs/architecture/dc3.2-database-data-model.md`
- `docs/research/dc1-retailer-data-source-readiness.md`
- `docs/research/dc2.1-source-audit.md`
- `docs/research/dc2.1-real-flyer-evaluation.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/retailer-marianos.md`
- `docs/research/retailer-garden-fresh.md`
- `docs/research/retailer-comparison.md`
- `src/db/schema/collections.js`, `src/db/collection-runs.js` (collection-run statuses and guards)

No database schema, migration, application code, script, endpoint, dashboard, deployment, commit, or push was made. All changes remain uncommitted for review.
