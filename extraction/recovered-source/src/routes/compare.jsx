import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Info, MoveHorizontal, Scale, TrendingDown } from "lucide-react";
import { EmptyState, PrimaryLink, SectionHeading, StoreLogo, StatusBadge } from "@/components/Bits";
import FoodIcon, { IconTile } from "@/components/FoodIcon";
import { CATEGORIES, COMPARE_ITEMS, DEFAULT_STORES, INITIAL_LIST, STORES } from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { useSettings } from "@/lib/settings";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/compare")({
  head: () => ({ meta: [{ title: "Price Comparison — Grocery Bunny" }] }),
  component: ComparePage,
});

function ComparePage() {
  const { settings } = useSettings();
  const [selected, setSelected] = useStored("gb.stores.v1", DEFAULT_STORES);
  const [onlyList, setOnlyList] = useState(false);
  const [list] = useStored("gb.list.v1", INITIAL_LIST);

  const activeStores = STORES.filter((store) => selected.includes(store.id));
  const listWords = new Set(
    list.flatMap((entry) => entry.name.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 3)),
  );

  const rows = COMPARE_ITEMS.filter(
    (item) =>
      activeStores.some((store) => item.prices[store.id]) &&
      (!onlyList ||
        item.name
          .toLowerCase()
          .split(/[^a-z]+/)
          .some((word) => word.length > 3 && listWords.has(word))),
  ).map(
    (item) => {
      const prices = activeStores
        .map((store) => ({ store, price: item.prices[store.id] }))
        .filter((entry) => typeof entry.price === "number");
      const values = prices.map((entry) => entry.price);
      const min = Math.min(...values);
      const max = Math.max(...values);
      return { item, prices, min, max };
    },
  );

  const totals = activeStores.map((store) => ({
    store,
    total: rows.reduce((sum, row) => sum + (row.item.prices[store.id] ?? 0), 0),
  }));
  const bestTotal = totals.length ? Math.min(...totals.map((entry) => entry.total)) : 0;
  const savings = rows.reduce((sum, row) => sum + (row.max - row.min), 0);

  const toggleStore = (id) =>
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((storeId) => storeId !== id) : [...previous, id],
    );

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-accent text-lg text-moss">Same list, four markets</p>
            <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
              Price comparison
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
              The everyday items a household buys most, priced side by side. The lowest comparable price on each
              row is marked, so you can decide whether splitting the shop is worth the drive.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card/80 px-3.5 py-2">
            <Scale className="h-4 w-4 text-moss" strokeWidth={1.9} />
            <span className="text-sm font-medium text-forest">{rows.length} items compared</span>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/70 p-4">
        <SectionHeading eyebrow="Stores in this comparison" title="Pick the markets to price" />
        <div className="mt-3 flex flex-wrap gap-2">
          {STORES.map((store) => {
            const active = selected.includes(store.id);
            return (
              <button
                key={store.id}
                type="button"
                onClick={() => toggleStore(store.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-forest/30 bg-sage/40 text-forest"
                    : "border-border bg-background text-muted-foreground hover:bg-muted",
                )}
              >
                <StoreLogo store={store} size="xs" />
                {store.name}
                {active && <Check className="h-3 w-3" strokeWidth={2.6} />}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyList((value) => !value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.7rem] font-medium",
              onlyList ? "border-forest/30 bg-butter/50 text-forest" : "border-border text-muted-foreground",
            )}
          >
            <IconTile name="ShoppingBasket" tint="butter" size="sm" className="h-5 w-5 rounded-md" />
            {onlyList ? "Showing only my list items" : "Only items on my list"}
          </button>
          <span className="text-[0.7rem] text-muted-foreground">
            Prices shown are sample data for the design.
          </span>
        </div>
      </section>

      {activeStores.length === 0 ? (
        <EmptyState
          title="No stores selected"
          description="Add at least one market and the comparison table will fill with prices."
          action={<PrimaryLink to="/stores">Choose your stores</PrimaryLink>}
        />
      ) : (
        <>
          <section>
            <SectionHeading
              eyebrow="Side by side"
              title="What each market charges"
              action={
                <span className="inline-flex items-center gap-1.5 text-[0.7rem] text-muted-foreground sm:hidden">
                  <MoveHorizontal className="h-3.5 w-3.5" strokeWidth={2} /> Swipe for all stores
                </span>
              }
            />
            <div className="mt-3 overflow-x-auto rounded-2xl border border-border/70 bg-card/80">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border/70 bg-cream/60">
                    <th className="sticky left-0 z-10 min-w-[190px] bg-cream/95 px-3 py-3 text-left text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">
                      Item
                    </th>
                    {activeStores.map((store) => (
                      <th key={store.id} className="px-3 py-3 text-left">
                        <span className="flex items-center gap-1.5">
                          <StoreLogo store={store} size="xs" />
                          <span className="text-[0.72rem] font-semibold text-forest">{store.name}</span>
                        </span>
                        <span className="mt-1 block">
                          <StatusBadge status={store.status} />
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-3 text-right text-[0.7rem] font-semibold uppercase tracking-wide text-muted-foreground">
                      Spread
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.item.id} className="border-b border-border/50 last:border-0">
                      <td className="sticky left-0 z-10 bg-card/95 px-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sage/35 text-forest">
                            <FoodIcon
                              name={CATEGORIES.find((category) => category.id === row.item.category)?.icon}
                              className="h-4 w-4"
                              strokeWidth={1.8}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[0.85rem] font-medium text-forest">
                              {row.item.name}
                            </span>
                            <span className="block text-[0.65rem] text-muted-foreground">{row.item.size}</span>
                          </span>
                        </div>
                      </td>
                      {row.prices.map(({ store, price }) => {
                        const isLowest = price === row.min;
                        const isHighest = price === row.max && row.max !== row.min;
                        return (
                          <td key={store.id} className="px-3 py-2.5 align-middle">
                            <div
                              className={cn(
                                "inline-flex flex-col rounded-xl px-2.5 py-1.5",
                                isLowest && settings.highlightLowest
                                  ? "bg-sage/50"
                                  : isHighest
                                    ? "bg-muted/70"
                                    : "bg-transparent",
                              )}
                            >
                              <span
                                className={cn(
                                  "font-heading text-[0.95rem] font-semibold",
                                  isLowest && settings.highlightLowest ? "text-forest" : "text-forest/80",
                                )}
                              >
                                {money(price, settings.currency)}
                              </span>
                              {isLowest && row.max !== row.min ? (
                                <span className="mt-0.5 inline-flex items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wide text-moss">
                                  <Check className="h-2.5 w-2.5" strokeWidth={3} /> Lowest
                                </span>
                              ) : isHighest ? (
                                <span className="mt-0.5 text-[0.6rem] uppercase tracking-wide text-muted-foreground">
                                  Highest
                                </span>
                              ) : (
                                <span className="mt-0.5 text-[0.6rem] text-muted-foreground">per {row.item.size}</span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-right text-[0.75rem] font-medium text-muted-foreground">
                        {row.max === row.min ? "—" : money(row.max - row.min, settings.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border/70 bg-cream/60">
                    <td className="sticky left-0 z-10 bg-cream/95 px-3 py-3 text-[0.75rem] font-semibold uppercase tracking-wide text-muted-foreground">
                      Basket total
                    </td>
                    {activeStores.map((store) => {
                      const entry = totals.find((item) => item.store.id === store.id);
                      const isBest = entry.total === bestTotal;
                      return (
                        <td key={store.id} className="px-3 py-3">
                          <span
                            className={cn(
                              "inline-flex flex-col rounded-xl px-2.5 py-1.5",
                              isBest ? "bg-forest text-cream" : "bg-card/70 text-forest",
                            )}
                          >
                            <span className="font-heading text-sm font-semibold">
                              {money(entry.total, settings.currency)}
                            </span>
                            <span
                              className={cn(
                                "text-[0.6rem] uppercase tracking-wide",
                                isBest ? "text-cream/80" : "text-muted-foreground",
                              )}
                            >
                              {isBest ? "Best basket" : "One-store shop"}
                            </span>
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <div className="rounded-2xl border border-border/70 bg-butter/30 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-accent text-lg leading-none text-moss">If you buy each at its cheapest</p>
                  <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Potential savings</h2>
                </div>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card/80 text-forest">
                  <TrendingDown className="h-5 w-5" strokeWidth={1.7} />
                </span>
              </div>
              <p className="mt-3 font-heading text-3xl font-semibold leading-none text-forest">
                {money(savings, settings.currency)}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-forest/75">
                Estimated across {rows.length} items, comparing the cheapest market for each against the most
                expensive. Not confirmed until you see the shelf price.
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/80 p-4">
              <p className="font-accent text-lg leading-none text-moss">One stop</p>
              <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Cheapest single store</h2>
              <p className="mt-2 text-sm leading-relaxed text-forest/75">
                {totals.length
                  ? `${totals.find((entry) => entry.total === bestTotal)?.store.name} comes in lowest for the whole basket at ${money(bestTotal, settings.currency)}.`
                  : "Pick a store to see the basket total."}
              </p>
              <ul className="mt-3 space-y-1.5">
                {totals
                  .slice()
                  .sort((a, b) => a.total - b.total)
                  .map((entry) => (
                    <li key={entry.store.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-1.5 text-forest/80">
                        <StoreLogo store={entry.store} size="xs" />
                        <span className="truncate">{entry.store.name}</span>
                      </span>
                      <span className="font-semibold text-forest">{money(entry.total, settings.currency)}</span>
                    </li>
                  ))}
              </ul>
              <p className="mt-3 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 h-3 w-3 shrink-0 text-moss" strokeWidth={2} />
                Only comparable items are counted. Package sizes differ, so check the unit price at the shelf.
              </p>
              <Link to="/grocery-list" className="mt-2 inline-flex text-xs font-semibold text-moss hover:text-forest">
                Back to the grocery list
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}