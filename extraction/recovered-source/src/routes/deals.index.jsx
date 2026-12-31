import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import DealCard, { TODAY } from "@/components/DealCard";
import { EmptyState, PrimaryLink, SecondaryLink, SectionHeading } from "@/components/Bits";
import FoodIcon from "@/components/FoodIcon";
import { CATEGORIES, DEALS, DEFAULT_STORES, STORES } from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { useSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/deals/")({
  validateSearch: (search) => ({
    search: typeof search.search === "string" ? search.search : undefined,
    category: typeof search.category === "string" ? search.category : undefined,
  }),
  head: () => ({ meta: [{ title: "Weekly Deals — Grocery Bunny" }] }),
  component: DealsPage,
});

const SORTS = [
  { id: "price-asc", label: "Lowest price" },
  { id: "discount-desc", label: "Largest discount" },
  { id: "newest", label: "Ending soonest" },
  { id: "alpha", label: "Alphabetical" },
];

function DealsPage() {
  const routeSearch = Route.useSearch();
  const { settings } = useSettings();
  const [selectedStores] = useStored("gb.stores.v1", DEFAULT_STORES);

  const [query, setQuery] = useState(routeSearch.search ?? "");
  const [category, setCategory] = useState(routeSearch.category ?? "all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [maxPrice, setMaxPrice] = useState(15);
  const [sort, setSort] = useState("price-asc");
  const [showExpired, setShowExpired] = useState(false);

  const storesInBasket = STORES.filter((store) => selectedStores.includes(store.id));

  const results = DEALS.filter((deal) => {
    if (!selectedStores.includes(deal.storeId)) return false;
    if (!showExpired && deal.expiresOn < TODAY) return false;
    if (category !== "all" && deal.category !== category) return false;
    if (storeFilter !== "all" && deal.storeId !== storeFilter) return false;
    if (deal.sale > maxPrice) return false;
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      if (!`${deal.name} ${deal.brand}`.toLowerCase().includes(needle)) return false;
    }
    return true;
  }).sort((a, b) => {
    if (sort === "price-asc") return a.sale - b.sale;
    if (sort === "discount-desc") return b.original / b.sale - a.original / a.sale;
    if (sort === "newest") return a.expiresOn.localeCompare(b.expiresOn);
    return a.name.localeCompare(b.name);
  });

  const filtersActive = query || category !== "all" || storeFilter !== "all" || maxPrice < 15 || showExpired;

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setStoreFilter("all");
    setMaxPrice(15);
    setShowExpired(false);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-accent text-lg text-moss">Week of December 31</p>
            <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
              Weekly deals
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
              Every price from the Illinois markets in your basket, filtered however your household shops.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-border bg-card/80 px-2 py-1.5">
            <button
              type="button"
              disabled
              aria-label="Previous week"
              className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground/50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="flex items-center gap-1.5 px-1 text-xs font-medium text-forest">
              <CalendarDays className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
              Dec 31 – Jan 6
            </span>
            <button
              type="button"
              disabled
              aria-label="Next week"
              className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground/50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative mt-5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-moss" strokeWidth={1.9} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search fruits, milk, snacks..."
            className="h-12 w-full rounded-full border border-border bg-card/90 pl-11 pr-11 text-sm text-forest placeholder:text-muted-foreground/80 focus:border-moss focus:outline-none focus:ring-2 focus:ring-sage/60"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-muted text-forest"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/70 p-4">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
              category === "all" ? "bg-forest text-cream" : "bg-muted text-forest/75 hover:bg-sage/40",
            )}
          >
            All shelves
          </button>
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                category === item.id ? "bg-forest text-cream" : "bg-muted text-forest/75 hover:bg-sage/40",
              )}
            >
              <FoodIcon name={item.icon} className="h-3.5 w-3.5" strokeWidth={1.8} />
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block min-w-0">
            <span className="mb-1 block text-[0.7rem] uppercase tracking-wide text-muted-foreground">Store</span>
            <select
              value={storeFilter}
              onChange={(event) => setStoreFilter(event.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-forest focus:border-moss focus:outline-none"
            >
              <option value="all">All my stores</option>
              {storesInBasket.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block min-w-0">
            <span className="mb-1 block text-[0.7rem] uppercase tracking-wide text-muted-foreground">
              Price up to ${maxPrice.toFixed(2)}
            </span>
            <div className="flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3">
              <input
                type="range"
                min="0.5"
                max="15"
                step="0.5"
                value={maxPrice}
                onChange={(event) => setMaxPrice(Number(event.target.value))}
                className="h-1.5 w-full accent-[hsl(var(--forest))]"
                aria-label="Maximum price"
              />
            </div>
          </label>

          <label className="block min-w-0">
            <span className="mb-1 flex items-center gap-1 text-[0.7rem] uppercase tracking-wide text-muted-foreground">
              <ArrowUpDown className="h-3 w-3" strokeWidth={2} /> Sort by
            </span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-forest focus:border-moss focus:outline-none"
            >
              {SORTS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => setShowExpired((value) => !value)}
              className={cn(
                "inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors",
                showExpired
                  ? "border-forest/30 bg-sage/40 text-forest"
                  : "border-border bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.9} />
              {showExpired ? "Hiding nothing" : "Include expired"}
            </button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          <strong className="font-semibold text-forest">{results.length}</strong>{" "}
          {results.length === 1 ? "deal matches" : "deals match"} your filters
        </p>
        {filtersActive && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-moss hover:text-forest"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.2} /> Clear filters
          </button>
        )}
      </div>

      {storesInBasket.length === 0 ? (
        <EmptyState
          title="No stores in your basket yet"
          description="Pick the markets you actually shop and their weekly ads will appear here."
          action={<PrimaryLink to="/stores">Choose your stores</PrimaryLink>}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No deals on this shelf"
          description="Nothing matches those filters this week. Try a wider price, another category, or clear the search."
          action={
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream"
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              currency={settings.currency}
              unitPref={settings.unit}
              showUnit={settings.showUnit}
            />
          ))}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-sage/20 px-4 py-3">
        <p className="flex items-center gap-2 text-[0.72rem] text-forest/70">
          <Sparkles className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
          Deal prices and discounts are sample data for the design.
        </p>
        <SecondaryLink to="/grocery-list" className="px-4 py-2 text-xs">
          Take it to your list
        </SecondaryLink>
      </section>
    </div>
  );
}