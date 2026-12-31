import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Flower2,
  Leaf,
  Percent,
  Scale,
  ShoppingBasket,
  Sparkles,
  Store,
  Tag,
  TrendingDown,
} from "lucide-react";
import { Image } from "@/components/ui/image";
import { BunnyMark } from "@/components/Brand";
import DealCard from "@/components/DealCard";
import { BotanicalDivider, DiscountBadge, EmptyState, SectionHeading, StoreLogo } from "@/components/Bits";
import FoodIcon, { IconTile, tintClass } from "@/components/FoodIcon";
import {
  CATEGORIES,
  COMPARE_ITEMS,
  DEALS,
  DEFAULT_RECENT,
  DEFAULT_STORES,
  HERO_IMAGE,
  INITIAL_LIST,
  QUICK_ACTIONS,
  SEASONAL,
  SEASONAL_IMAGE,
  STORES,
  TODAY,
} from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { useSettings } from "@/lib/settings";
import { estimateBasket, matchDeal } from "@/lib/basket";
import { money, shortDate, savings } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "Grocery Bunny — weekly grocery deals for the family table" }],
  }),
  component: HomePage,
});

function HomePage() {
  const { settings } = useSettings();
  const [selected] = useStored("gb.stores.v1", DEFAULT_STORES);
  const [list] = useStored("gb.list.v1", INITIAL_LIST);
  const [recent] = useStored("gb.recent.v1", DEFAULT_RECENT);

  const activeDeals = DEALS.filter((deal) => deal.expiresOn >= TODAY);
  const picked = STORES.filter((store) => selected.includes(store.id));
  const featured = activeDeals.filter((deal) => deal.featured).slice(0, 4);
  const gardenPicks = activeDeals.filter((deal) => deal.gardenPick).slice(0, 6);
  const recentDeals = recent.map((id) => DEALS.find((deal) => deal.id === id)).filter(Boolean).slice(0, 4);

  const checkedCount = list.filter((item) => item.checked).length;
  const basketTotal = estimateBasket(list);
  const savedInList = list.reduce((total, item) => {
    const deal = matchDeal(item.name);
    return total + (deal ? savings(deal) * item.qty : 0);
  }, 0);

  const comparedRows = COMPARE_ITEMS.map((item) => {
    const prices = picked.map((store) => ({ store, price: item.prices[store.id] })).filter((row) => row.price);
    if (!prices.length) return null;
    const values = prices.map((row) => row.price);
    return { item, prices, min: Math.min(...values), max: Math.max(...values) };
  }).filter(Boolean);

  const estimatedSavings = comparedRows.reduce((total, row) => total + (row.max - row.min), 0);

  return (
    <div className="space-y-9">
      <section className="relative overflow-hidden rounded-[2rem] border border-border/70 bg-cream/60">
        <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-sage/45 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/3 h-48 w-48 rounded-full bg-butter/45 blur-3xl" />
        <div className="relative grid items-center gap-8 p-6 sm:p-9 lg:grid-cols-[1.05fr_0.95fr] lg:gap-6">
          <div className="min-w-0">
            <p className="font-accent text-xl text-moss">Hello, neighbor</p>
            <h1 className="mt-1 font-heading text-[2.1rem] font-semibold leading-[1.08] tracking-tight text-forest sm:text-[2.7rem]">
              Fresh deals for the <span className="italic text-moss">family table</span>.
            </h1>
            <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-forest/75">
              Every weekly ad from the Illinois markets you shop, in one basket — with the household list, the
              cheapest store for each item, and what you would save before you leave the house.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Link
                to="/deals"
                className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-forest/90"
              >
                Browse weekly deals
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
              <Link
                to="/grocery-list"
                className="inline-flex items-center gap-2 rounded-full border border-forest/25 bg-card/80 px-5 py-2.5 text-sm font-semibold text-forest transition-colors hover:bg-sage/40"
              >
                Build your list
              </Link>
            </div>

            <dl className="mt-6 flex flex-wrap gap-x-7 gap-y-3">
              {[
                { value: picked.length, label: "markets in the basket" },
                { value: activeDeals.length, label: "deals this week" },
                { value: money(estimatedSavings, settings.currency), label: "potential savings" },
              ].map((fact) => (
                <div key={fact.label}>
                  <dt className="font-heading text-xl font-semibold text-forest">{fact.value}</dt>
                  <dd className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">{fact.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div className="overflow-hidden rounded-[1.6rem] border border-border/70 bg-card">
              <Image
                src={HERO_IMAGE}
                alt="A bunny holding a basket of carrots and strawberries in a garden market"
                className="aspect-square w-full object-cover"
                fittingType="fill"
              />
            </div>
            <div className="absolute -bottom-4 left-3 flex items-center gap-2 rounded-2xl border border-border/70 bg-card/95 px-3 py-2 shadow-sm sm:left-5">
              <BunnyMark className="h-7 w-7" />
              <span className="min-w-0">
                <span className="block text-[0.68rem] uppercase tracking-wide text-muted-foreground">This week</span>
                <span className="block text-sm font-semibold text-forest">Winter market is open</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <p className="flex items-center justify-center gap-2 rounded-full bg-sage/25 px-4 py-2 text-center text-[0.72rem] text-forest/70">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-moss" strokeWidth={1.8} />
        Store ads, prices, savings and the grocery list on this site are sample data for the design.
      </p>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold text-forest">Your stores</h2>
            <p className="text-sm text-muted-foreground">
              {picked.length} of {STORES.length} markets feed your deals.
            </p>
          </div>
          <Link to="/stores" className="inline-flex items-center gap-1.5 text-sm font-medium text-moss hover:text-forest">
            <Store className="h-4 w-4" strokeWidth={1.8} />
            Change stores
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {picked.length > 0 ? (
            picked.map((store) => (
              <div
                key={store.id}
                className="flex min-w-0 items-center gap-2.5 rounded-2xl border border-border/70 bg-card/80 px-3 py-2"
              >
                <StoreLogo store={store} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-forest">{store.name}</span>
                  <span className="block truncate text-[0.7rem] text-muted-foreground">{store.note}</span>
                </span>
                <Check className="ml-auto h-4 w-4 shrink-0 text-moss" strokeWidth={2} />
              </div>
            ))
          ) : (
            <p className="col-span-full rounded-2xl border border-dashed border-moss/40 bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
              No stores chosen yet. Pick a market and its weekly ad will grow here.
            </p>
          )}
        </div>
      </section>

      <section>
        <SectionHeading
          eyebrow="This week's ads"
          title="The brightest deals in the basket"
          description="Four offers worth planning a meal around, pulled from every market you follow."
          action={
            <Link to="/deals" className="inline-flex items-center gap-1 text-sm font-semibold text-moss hover:text-forest">
              All deals <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          }
        />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {featured.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              currency={settings.currency}
              unitPref={settings.unit}
              showUnit={settings.showUnit}
            />
          ))}
        </div>
      </section>

      <section className="rounded-[2rem] border border-border/70 bg-sage/20 p-5 sm:p-7">
        <SectionHeading
          eyebrow="Grocery Bunny's own shelf"
          title="Garden Picks"
          description="Hand-picked each week by the bunny: good prices, real ingredients, things a household actually finishes."
          action={<DiscountBadge tone="forest">Curated weekly</DiscountBadge>}
        />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {gardenPicks.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              currency={settings.currency}
              unitPref={settings.unit}
              showUnit={settings.showUnit}
            />
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-[2rem] border border-border/70 bg-card/70">
        <div className="grid items-center gap-0 md:grid-cols-2">
          <div className="order-2 p-6 sm:p-8 md:order-1">
            <p className="font-accent text-lg text-moss">{SEASONAL.season} collection</p>
            <h2 className="mt-1 font-heading text-2xl font-semibold text-forest">{SEASONAL.title}</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-forest/75">{SEASONAL.blurb}</p>
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-butter/50 px-3 py-1 text-[0.72rem] font-medium text-forest">
              <Leaf className="h-3.5 w-3.5 text-moss" strokeWidth={1.8} />
              {shortDate(SEASONAL.period.start)} – {shortDate(SEASONAL.period.end)}
            </p>
            <div className="mt-4">
              <Link
                to="/seasonal"
                className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream hover:bg-forest/90"
              >
                <Flower2 className="h-4 w-4" strokeWidth={1.9} />
                Explore seasonal picks
              </Link>
            </div>
          </div>
          <div className="order-1 md:order-2">
            <Image
              src={SEASONAL_IMAGE}
              alt="Watercolor winter market harvest of citrus, greens and root vegetables"
              className="h-56 w-full object-cover md:h-full"
              fittingType="fill"
            />
          </div>
        </div>
      </section>

      <section className={cn("grid gap-4", settings.showSavings && "lg:grid-cols-2")}>
        <div className="rounded-[1.6rem] border border-border/70 bg-card/80 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-accent text-lg leading-none text-moss">Your kitchen</p>
              <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Grocery list</h2>
            </div>
            <IconTile name="ShoppingBasket" tint="sage" />
          </div>
          <p className="mt-3 font-heading text-3xl font-semibold leading-none text-forest">
            {checkedCount}
            <span className="text-lg font-normal text-muted-foreground"> of {list.length} items picked</span>
          </p>
          <p className="mt-2 line-clamp-none text-sm leading-relaxed text-forest/70">
            {list
              .slice(0, 4)
              .map((item) => item.name)
              .join(" · ")}
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-forest transition-all"
              style={{ width: `${list.length ? Math.round((checkedCount / list.length) * 100) : 0}%` }}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              Basket at sample prices <strong className="font-semibold text-forest">{money(basketTotal, settings.currency)}</strong>
            </span>
            <Link to="/grocery-list" className="inline-flex items-center gap-1 text-sm font-semibold text-moss hover:text-forest">
              Open list <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>
        </div>

        {settings.showSavings && (
        <div className="rounded-[1.6rem] border border-border/70 bg-butter/30 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-accent text-lg leading-none text-moss">If you split the shop</p>
              <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Estimated savings</h2>
            </div>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-card/80 text-forest">
              <TrendingDown className="h-6 w-6" strokeWidth={1.6} />
            </span>
          </div>
          <p className="mt-3 font-heading text-3xl font-semibold leading-none text-forest">
            {money(estimatedSavings, settings.currency)}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-forest/70">
            Across {comparedRows.length} everyday items, buying each at its cheapest market instead of the priciest
            one. Estimated, not confirmed — shelf prices move.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1 text-[0.72rem] font-medium text-forest">
              <Percent className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
              Sample prices
            </span>
            <Link
              to="/compare"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3 py-1 text-[0.72rem] font-semibold text-cream hover:bg-forest/90"
            >
              <Scale className="h-3.5 w-3.5" strokeWidth={1.9} />
              Compare stores
            </Link>
          </div>
        </div>
        )}
      </section>

      <section>
        <SectionHeading
          eyebrow="A quick look"
          title="Price comparison"
          description="The same three items, priced at every market in your basket."
          action={
            <Link to="/compare" className="inline-flex items-center gap-1 text-sm font-semibold text-moss hover:text-forest">
              Full comparison <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          }
        />
        <div className="mt-4 grid gap-2.5">
          {comparedRows.slice(0, 3).map((row) => (
            <div key={row.item.id} className="rounded-2xl border border-border/70 bg-card/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium text-forest">{row.item.name}</span>
                <span className="shrink-0 text-[0.7rem] text-muted-foreground">{row.item.size}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {row.prices.map(({ store, price }) => (
                  <span
                    key={store.id}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.72rem]",
                      price === row.min
                        ? "bg-sage/60 font-semibold text-forest"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <StoreLogo store={store} size="xs" />
                    {money(price, settings.currency)}
                    {price === row.min && <Check className="h-3 w-3" strokeWidth={2.4} />}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {comparedRows.length === 0 && (
            <p className="rounded-2xl border border-dashed border-moss/40 px-4 py-6 text-center text-sm text-muted-foreground">
              Choose at least one store to see prices side by side.
            </p>
          )}
        </div>
      </section>

      <BotanicalDivider />

      <section>
        <SectionHeading
          eyebrow="Walk the aisles"
          title="Shop by category"
          description="Nine shelves, from the produce crate to the snack drawer."
        />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.filter((category) => category.id !== "holiday").map((category) => (
            <Link
              key={category.id}
              to="/deals"
              search={{ category: category.id }}
              className="group flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-border/70 bg-card/80 p-3.5 transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-26px_hsl(var(--forest)/0.9)]"
            >
              <span className={cn("grid h-11 w-11 place-items-center rounded-xl text-forest", tintClass(category.tint))}>
                <FoodIcon name={category.icon} className="h-6 w-6" />
              </span>
              <span className="text-sm font-medium text-forest">{category.label}</span>
              <span className="text-[0.7rem] text-muted-foreground">
                {activeDeals.filter((deal) => deal.category === category.id).length} deals
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading
          eyebrow="Back to the basket"
          title="Recently viewed"
          description="The deals you opened last, kept for the next shopping trip."
        />
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {recentDeals.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              currency={settings.currency}
              unitPref={settings.unit}
              showUnit={settings.showUnit}
            />
          ))}
          {recentDeals.length === 0 && (
            <div className="col-span-full">
              <EmptyState
                compact
                title="Nothing opened yet"
                description="Deals you look at will be waiting here, so you can find your way back to them."
              />
            </div>
          )}
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="Where to next" title="Quick actions" />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_ACTIONS.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border/70 bg-card/80 p-4 transition-all hover:-translate-y-0.5 hover:shadow-[0_16px_30px_-26px_hsl(var(--forest)/0.9)]"
            >
              <IconTile name={action.icon} tint={action.tint} />
              <span className="font-heading text-[0.98rem] font-semibold text-forest">{action.title}</span>
              <span className="text-[0.8rem] leading-relaxed text-muted-foreground">{action.description}</span>
              <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[0.72rem] font-semibold text-moss">
                Open <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[1.6rem] border border-border/70 bg-forest px-5 py-5 text-cream sm:px-7">
        <div className="min-w-0">
          <p className="font-accent text-lg text-sage">Before you go</p>
          <h2 className="mt-0.5 font-heading text-xl font-semibold">Four markets, one basket, one list.</h2>
          <p className="mt-1 max-w-lg text-sm text-cream/75">
            Adjust which stores feed your deals, or set your currency and units once and let the prices do the rest.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/stores"
            className="inline-flex items-center gap-2 rounded-full bg-cream px-4 py-2 text-sm font-semibold text-forest hover:bg-cream/90"
          >
            <Store className="h-4 w-4" strokeWidth={1.9} />
            Stores
          </Link>
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 rounded-full border border-cream/30 px-4 py-2 text-sm font-semibold text-cream hover:bg-cream/10"
          >
            <Tag className="h-4 w-4" strokeWidth={1.9} />
            Preferences
          </Link>
        </div>
      </section>
    </div>
  );
}