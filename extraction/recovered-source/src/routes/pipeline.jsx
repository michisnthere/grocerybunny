import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  Database,
  FlaskConical,
  Info,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Store,
} from "lucide-react";
import { getPipelineStatus, runScrapes, setStoreSource } from "@/lib/server-fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/pipeline")({
  ssr: false,
  head: () => ({ meta: [{ title: "Deal pipeline — Grocery Bunny" }] }),
  component: PipelinePage,
});

const RUN_STATUS = {
  success: { label: "Successful", box: "bg-sage/50 text-forest", dot: "bg-forest" },
  partial: { label: "Partial", box: "bg-butter/60 text-forest", dot: "bg-carrot" },
  needs_attention: { label: "Needs attention", box: "bg-butter/60 text-forest", dot: "bg-carrot" },
  failed: { label: "Failed", box: "bg-strawberry/25 text-forest", dot: "bg-strawberry" },
  not_configured: { label: "Not configured", box: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/60" },
  skipped: { label: "Already running", box: "bg-lavender/40 text-forest", dot: "bg-moss" },
};

const SOURCE_LABEL = { sample: "Sample feed", url: "Permitted feed URL", none: "No source" };

const STEPS = [
  { title: "Collect", text: "Each store adapter retrieves its permitted source." },
  { title: "Extract", text: "Store-specific fields become plain product records." },
  { title: "Normalize", text: "Categories, package sizes and unit prices are standardised." },
  { title: "Validate", text: "Missing or implausible records are rejected, never invented." },
  { title: "Save", text: "Valid deals are upserted by a stable match key." },
  { title: "Serve", text: "The site reads prepared deals, never a live store page." },
];

function RunPill({ status }) {
  const style = RUN_STATUS[status] ?? RUN_STATUS.not_configured;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.68rem] font-semibold", style.box)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {style.label}
    </span>
  );
}

function when(iso) {
  if (!iso) return "Never";
  return format(new Date(iso), "MMM d, h:mm a");
}

function StoreCard({ store, onRun, onSaveSource, busy, saving }) {
  const [url, setUrl] = useState(store.source?.feed_url ?? "");
  const kind = store.source?.kind ?? "none";
  const last = store.lastRun;

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border/70 bg-card/80 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 font-heading text-base font-semibold text-forest">
            <Store className="h-4 w-4 text-moss" strokeWidth={1.9} />
            {store.name}
          </h3>
          <p className="mt-0.5 text-[0.7rem] text-muted-foreground">
            Source: {SOURCE_LABEL[kind] ?? kind}
            {kind === "url" && store.source?.feed_url ? ` · ${store.source.feed_url.replace(/^https?:\/\//, "").slice(0, 34)}` : ""}
          </p>
        </div>
        <RunPill status={last?.status ?? "not_configured"} />
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-sage/20 px-3 py-2">
        <div>
          <dt className="text-[0.6rem] uppercase tracking-wide text-muted-foreground">Active</dt>
          <dd className="font-heading text-base font-semibold text-forest">{store.active}</dd>
        </div>
        <div>
          <dt className="text-[0.6rem] uppercase tracking-wide text-muted-foreground">Stored</dt>
          <dd className="font-heading text-base font-semibold text-forest">{store.total}</dd>
        </div>
        <div>
          <dt className="text-[0.6rem] uppercase tracking-wide text-muted-foreground">Last run</dt>
          <dd className="text-[0.7rem] font-medium text-forest">{when(last?.finished_at)}</dd>
        </div>
      </dl>

      {last?.message && (
        <p className="mt-2 rounded-xl bg-background/70 px-2.5 py-2 text-[0.7rem] leading-relaxed text-forest/75">
          {last.message}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onRun(store.id)}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3.5 py-2 text-xs font-semibold text-cream hover:bg-forest/90 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" strokeWidth={2.2} />}
          Run scrape
        </button>
        <button
          type="button"
          onClick={() => onSaveSource({ storeId: store.id, kind: "sample", feedUrl: "" })}
          disabled={saving || kind === "sample"}
          className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 px-3.5 py-2 text-xs font-semibold text-forest hover:bg-sage/30 disabled:opacity-50"
        >
          <FlaskConical className="h-3.5 w-3.5" strokeWidth={2} />
          Use sample feed
        </button>
        {kind !== "none" && (
          <button
            type="button"
            onClick={() => onSaveSource({ storeId: store.id, kind: "none", feedUrl: "" })}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"
          >
            Turn off
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-1.5 sm:flex-row">
        <input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://store.example/weekly-ad.json"
          className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-xs text-forest placeholder:text-muted-foreground/70 focus:border-moss focus:outline-none"
        />
        <button
          type="button"
          onClick={() => onSaveSource({ storeId: store.id, kind: "url", feedUrl: url })}
          disabled={saving || !url.trim()}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-sage/40 px-3 text-xs font-semibold text-forest hover:bg-sage/60 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
          Save source
        </button>
      </div>
    </div>
  );
}

function PipelinePage() {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["pipeline"], queryFn: () => getPipelineStatus() });
  const runFn = useServerFn(runScrapes);
  const sourceFn = useServerFn(setStoreSource);

  const run = useMutation({
    mutationFn: (storeId) => runFn({ data: storeId ? { storeId } : {} }),
    onSuccess: (result) => {
      toast.success(`Run finished: ${result.runs.map((item) => `${item.store_id} ${item.status}`).join(", ")}`);
      queryClient.invalidateQueries({ queryKey: ["pipeline"] });
    },
    onError: (error) => toast.error(`The run could not finish: ${error.message}`),
  });

  const saveSource = useMutation({
    mutationFn: (payload) => sourceFn({ data: payload }),
    onSuccess: () => {
      toast.success("Source saved");
      queryClient.invalidateQueries({ queryKey: ["pipeline"] });
    },
    onError: (error) => toast.error(`The source could not be saved: ${error.message}`),
  });

  const stores = status.data?.stores ?? [];
  const runs = status.data?.runs ?? [];
  const totals = status.data?.totals;
  const busyStore = run.isPending ? (run.variables ?? "all") : null;

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-accent text-lg text-moss">Behind the garden gate</p>
            <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
              Deal pipeline
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
              Collection runs on the server, never in a visitor's browser. Each store has its own adapter, and every
              record is normalised, validated and stored before the site reads it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => run.mutate(undefined)}
            disabled={run.isPending}
            className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream hover:bg-forest/90 disabled:opacity-60"
          >
            {run.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" strokeWidth={2} />}
            Run all stores
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[
            { label: "Active deals", value: totals?.active ?? "—", icon: Database },
            { label: "Records stored", value: totals?.records ?? "—", icon: Database },
            { label: "Sources configured", value: totals ? `${totals.configured} / ${stores.length}` : "—", icon: Store },
            {
              label: `Stale ${totals?.staleAfterDays ?? 7}+ days`,
              value: totals?.staleActive ?? "—",
              icon: ShieldCheck,
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <div key={tile.label} className="rounded-2xl border border-border/70 bg-card/80 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[0.62rem] uppercase tracking-wide text-muted-foreground">
                  <Icon className="h-3 w-3 text-moss" strokeWidth={2} />
                  {tile.label}
                </p>
                <p className="mt-1 font-heading text-xl font-semibold text-forest">{tile.value}</p>
              </div>
            );
          })}
        </div>
      </section>

      {status.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-strawberry/40 bg-strawberry/15 px-4 py-3">
          <p className="text-sm text-forest">The pipeline status could not be loaded.</p>
          <button
            type="button"
            onClick={() => status.refetch()}
            className="rounded-full bg-forest px-4 py-1.5 text-xs font-semibold text-cream"
          >
            Try again
          </button>
        </div>
      )}

      <section>
        <h2 className="font-heading text-lg font-semibold text-forest">Stores</h2>
        <p className="text-sm text-muted-foreground">
          Configure a permitted source per store, then run it. A store without a source reports exactly that and
          changes nothing.
        </p>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {status.isLoading
            ? [0, 1, 2, 3].map((key) => (
                <div key={key} className="h-56 animate-pulse rounded-2xl border border-border/70 bg-card/60" />
              ))
            : stores.map((store) => (
                <StoreCard
                  key={store.id}
                  store={store}
                  busy={run.isPending && (busyStore === store.id || busyStore === "all")}
                  saving={saveSource.isPending && saveSource.variables?.storeId === store.id}
                  onRun={(storeId) => run.mutate(storeId)}
                  onSaveSource={(payload) => saveSource.mutate(payload)}
                />
              ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
        <h2 className="font-heading text-lg font-semibold text-forest">How a run works</h2>
        <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex items-start gap-2.5 rounded-xl bg-background/60 px-3 py-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sage/50 text-[0.65rem] font-semibold text-forest">
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[0.8rem] font-semibold text-forest">{step.title}</span>
                <span className="block text-[0.7rem] leading-relaxed text-muted-foreground">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sage/20 px-3 py-2 text-[0.7rem] text-forest/75">
          <Info className="h-3.5 w-3.5 shrink-0 text-moss" strokeWidth={2} />
          A failed or empty run never deletes earlier records and never marks them expired. Missing information stays
          missing instead of being guessed.
        </div>
      </section>

      <section>
        <h2 className="font-heading text-lg font-semibold text-forest">Run history</h2>
        {runs.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-dashed border-moss/35 bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
            No runs yet. Configure a store above and press run.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-2xl border border-border/70 bg-card/80">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-cream/60 text-left text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2.5">Finished</th>
                  <th className="px-3 py-2.5">Store</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Retrieved</th>
                  <th className="px-3 py-2.5">Valid</th>
                  <th className="px-3 py-2.5">Rejected</th>
                  <th className="px-3 py-2.5">Saved</th>
                  <th className="px-3 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((item) => (
                  <tr key={item.id} className="border-b border-border/50 last:border-0">
                    <td className="whitespace-nowrap px-3 py-2 text-[0.72rem] text-muted-foreground">
                      {when(item.finished_at ?? item.created_date)}
                    </td>
                    <td className="px-3 py-2 text-[0.8rem] font-medium text-forest">
                      {stores.find((store) => store.id === item.store_id)?.name ?? item.store_id}
                    </td>
                    <td className="px-3 py-2">
                      <RunPill status={item.status} />
                    </td>
                    <td className="px-3 py-2 text-[0.8rem] text-forest">{item.retrieved ?? 0}</td>
                    <td className="px-3 py-2 text-[0.8rem] text-forest">{item.valid ?? 0}</td>
                    <td className="px-3 py-2 text-[0.8rem] text-forest">{item.rejected ?? 0}</td>
                    <td className="px-3 py-2 text-[0.8rem] text-forest">
                      {(item.created ?? 0) + (item.updated ?? 0)}
                    </td>
                    <td className="max-w-[280px] px-3 py-2 text-[0.7rem] leading-relaxed text-muted-foreground">
                      {item.message}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 bg-sage/20 p-4 sm:p-5">
        <h2 className="font-heading text-lg font-semibold text-forest">Scheduled runs</h2>
        <p className="mt-1 text-sm leading-relaxed text-forest/75">
          A scheduler can collect without anyone opening the site. The run token is set, so the endpoint is armed and
          refuses any request that does not carry it.
        </p>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          {[
            { label: "Method", value: "POST" },
            { label: "Path", value: "/api/public-routes/scrape/run" },
            { label: "Header", value: "x-scrape-token: <your run token>" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-card/80 px-3 py-2">
              <dt className="text-[0.6rem] uppercase tracking-wide text-muted-foreground">{item.label}</dt>
              <dd className="mt-0.5 break-words font-mono text-[0.72rem] text-forest">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[0.7rem] leading-relaxed text-muted-foreground">
          The endpoint runs every store in turn and returns one summary per store. A request that arrives while a
          store is already running is skipped rather than started twice, and a lock left behind by a failed run
          expires after three minutes. Until the app is published there is no public address for a scheduler to call,
          so runs stay manual for now.
        </p>
      </section>

      <section className="rounded-2xl border border-border/70 bg-butter/25 p-4 sm:p-5">
        <h2 className="font-heading text-lg font-semibold text-forest">Deal states and freshness</h2>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {[
            { state: "Active", text: "Inside its promotion period and verified in the latest successful run." },
            { state: "Expired", text: "Its end date has passed. Kept for history, hidden from current deals." },
            { state: "Unverified", text: "Seen before but missing from the newest run. Not shown as current, never auto-deleted." },
            { state: "Unavailable", text: "The store withdrew it. Only set when the removal was reliably observed." },
          ].map((item) => (
            <li key={item.state} className="rounded-xl bg-card/80 px-3 py-2">
              <p className="text-[0.78rem] font-semibold text-forest">{item.state}</p>
              <p className="text-[0.7rem] leading-relaxed text-muted-foreground">{item.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex items-start gap-1.5 text-[0.7rem] leading-relaxed text-forest/75">
          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-moss" strokeWidth={2} />
          The weekly deal pages still read the curated sample catalog. Pointing them at these verified records is the
          next milestone, so nothing a run collects appears on the site yet.
        </p>
      </section>
    </div>
  );
}