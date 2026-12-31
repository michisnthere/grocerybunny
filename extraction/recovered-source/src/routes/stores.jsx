import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Check, Info, Plus, ShoppingBasket } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, PrimaryLink, SectionHeading, StatusBadge, StoreLogo } from "@/components/Bits";
import { STORES, DEFAULT_STORES, BUNNY_EMPTY_IMAGE } from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/stores")({
  head: () => ({ meta: [{ title: "Store Selection — Grocery Bunny" }] }),
  component: StoresPage,
});

function StoresPage() {
  const [selected, setSelected] = useStored("gb.stores.v1", DEFAULT_STORES);

  const toggle = (id) =>
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((storeId) => storeId !== id) : [...previous, id],
    );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-6">
        <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="font-accent text-lg text-moss">Where do you shop?</p>
              <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
                Store selection
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
                Pick the markets your household actually visits. Their weekly ads, prices and comparison columns
                follow you through the whole site.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 px-3.5 py-2">
              <ShoppingBasket className="h-4 w-4 text-moss" strokeWidth={1.9} />
              <span className="text-sm font-medium text-forest">
                {selected.length} of {STORES.length} selected
              </span>
            </div>
          </div>
        </section>

        <section>
          <SectionHeading
            eyebrow="Illinois markets"
            title="Available stores"
            description="Four markets with weekly ads, refreshed through the week."
          />
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {STORES.map((store) => {
              const active = selected.includes(store.id);
              return (
                <div
                  key={store.id}
                  className={cn(
                    "relative flex min-w-0 flex-col rounded-2xl border p-4 transition-all",
                    active
                      ? "border-forest/40 bg-sage/25 shadow-[0_16px_30px_-26px_hsl(var(--forest)/0.9)]"
                      : "border-border bg-card/80",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="grid h-16 w-24 place-items-center rounded-xl border border-border/60 bg-background">
                      <StoreLogo store={store} size="md" />
                    </div>
                    <button
                      type="button"
                      onClick={() => toggle(store.id)}
                      aria-label={active ? `Remove ${store.name}` : `Add ${store.name}`}
                      className={cn(
                        "grid h-6 w-6 place-items-center rounded-md border transition-colors",
                        active
                          ? "border-forest bg-forest text-cream"
                          : "border-moss/40 bg-background text-transparent hover:border-forest",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </button>
                  </div>

                  <h3 className="mt-3 font-heading text-base font-semibold text-forest">{store.name}</h3>
                  <p className="mt-0.5 text-[0.72rem] text-muted-foreground">{store.note}</p>

                  <div className="mt-2 flex items-center gap-1.5">
                    <StatusBadge status={store.status} />
                    {active && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-forest/10 px-2 py-0.5 text-[0.65rem] font-semibold text-forest">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} /> Selected
                      </span>
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`About ${store.name}`}
                          className="ml-auto grid h-6 w-6 place-items-center rounded-full text-moss hover:bg-sage/40"
                        >
                          <Info className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-[220px] rounded-xl border border-border bg-cream text-xs text-forest">
                        {store.detail}
                      </TooltipContent>
                    </Tooltip>
                  </div>

                  <p className="mt-2 text-[0.75rem] leading-relaxed text-forest/70">{store.detail}</p>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => toast.info("More Illinois markets are coming soon.")}
              className="flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-moss/40 bg-card/50 p-4 text-center transition-colors hover:bg-sage/20"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full border border-moss/40 text-moss">
                <Plus className="h-5 w-5" strokeWidth={2} />
              </span>
              <span className="text-sm font-medium text-forest">Add another store</span>
              <span className="text-[0.7rem] text-muted-foreground">
                More Illinois markets are on the way
              </span>
            </button>
          </div>
        </section>

        {selected.length === 0 && (
          <EmptyState
            image={BUNNY_EMPTY_IMAGE}
            title="Your basket is empty"
            description="The bunny is waiting by an empty basket. Tick a market above and its weekly ad will fill the pages."
            action={<PrimaryLink to="/deals">See all deals</PrimaryLink>}
          />
        )}

        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-sage/20 px-4 py-3">
          <p className="text-[0.72rem] text-forest/70">
            Your selection is saved on this device and applies to deals, the list and the comparison table.
          </p>
          <Link
            to="/deals"
            className="inline-flex items-center gap-2 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-cream hover:bg-forest/90"
          >
            Go to weekly deals
          </Link>
        </section>
      </div>
    </TooltipProvider>
  );
}