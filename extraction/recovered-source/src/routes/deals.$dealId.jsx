import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Clock,
  Info,
  Plus,
  ShoppingBasket,
  Sparkles,
  Store,
  Tag,
} from "lucide-react";
import DealCard, { TODAY } from "@/components/DealCard";
import { BotanicalDivider, DiscountBadge, EmptyState, SectionHeading, StoreLogo } from "@/components/Bits";
import FoodIcon, { tintClass } from "@/components/FoodIcon";
import {
  CATEGORIES,
  DEALS,
  DEFAULT_RECENT,
  INITIAL_LIST,
  STORES,
} from "@/data/grocery";
import { useStored } from "@/lib/useStored";
import { useSettings } from "@/lib/settings";
import { discountPercent, longDate, money, savings, sizeLabel, unitPriceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/deals/$dealId")({
  head: () => ({ meta: [{ title: "Deal details — Grocery Bunny" }] }),
  component: DealDetailPage,
});

function DealDetailPage() {
  const { dealId } = Route.useParams();
  const { settings } = useSettings();
  const [items, setItems] = useStored("gb.list.v1", INITIAL_LIST);
  const [, setRecent] = useStored("gb.recent.v1", DEFAULT_RECENT);
  const [added, setAdded] = useState(false);

  const deal = DEALS.find((item) => item.id === dealId);

  useEffect(() => {
    if (!deal) return;
    setRecent((previous) => [deal.id, ...previous.filter((id) => id !== deal.id)].slice(0, 6));
  }, [deal, setRecent]);

  if (!deal) {
    return (
      <EmptyState
        title="This deal has left the shelf"
        description="The offer you followed is no longer listed. The rest of this week's ads are still open."
        action={
          <Link
            to="/deals"
            className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream"
          >
            Back to weekly deals
          </Link>
        }
      />
    );
  }

  const store = STORES.find((item) => item.id === deal.storeId);
  const category = CATEGORIES.find((item) => item.id === deal.category);
  const expired = deal.expiresOn < TODAY;
  const inList = items.some((item) => item.name.toLowerCase() === deal.name.toLowerCase());
  const related = DEALS.filter(
    (item) => item.category === deal.category && item.id !== deal.id && item.expiresOn >= TODAY,
  ).slice(0, 3);

  const addToList = () => {
    if (inList) {
      toast.info(`${deal.name} is already on your list`);
      return;
    }
    setItems((previous) => [
      ...previous,
      {
        id: `d-${deal.id}-${previous.length + 1}`,
        name: deal.name,
        category: deal.category,
        qty: 1,
        checked: false,
        custom: false,
      },
    ]);
    setAdded(true);
    toast.success(`${deal.name} added to your grocery list`);
  };

  return (
    <div className="space-y-7">
      <Link to="/deals" className="inline-flex items-center gap-1.5 text-sm font-medium text-moss hover:text-forest">
        <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        Back to weekly deals
      </Link>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="rounded-[1.8rem] border border-border/70 bg-card/80 p-4">
          <div className={cn("relative grid aspect-square place-items-center overflow-hidden rounded-[1.4rem]", tintClass(category?.tint))}>
            <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-cream/40" />
            <span className="pointer-events-none absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-cream/30" />
            <FoodIcon name={category?.icon} className="relative h-32 w-32 text-forest/60" strokeWidth={1} />
            <span className="absolute left-3 top-3">
              {expired ? <DiscountBadge tone="sage">Expired</DiscountBadge> : <DiscountBadge>{deal.badge}</DiscountBadge>}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {[category?.tint, "butter", "lavender"].map((tint, index) => (
              <div
                key={tint + index}
                className={cn("grid h-20 place-items-center rounded-2xl border border-border/60", tintClass(tint))}
              >
                <FoodIcon name={category?.icon} className="h-7 w-7 text-forest/60" strokeWidth={1.3} />
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[0.72rem] uppercase tracking-wide text-muted-foreground">{deal.brand}</p>
          <h1 className="mt-1 font-heading text-[1.8rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.1rem]">
            {deal.name}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-2xl border border-border/70 bg-card/80 px-3 py-2">
              <StoreLogo store={store} size="sm" />
              <span className="min-w-0">
                <span className="block text-[0.65rem] uppercase tracking-wide text-muted-foreground">At</span>
                <span className="block truncate text-sm font-medium text-forest">{store?.name}</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sage/35 px-3 py-1.5 text-[0.72rem] font-medium text-forest">
              <Tag className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
              {category?.label}
            </span>
            <span className="text-[0.72rem] text-muted-foreground">{sizeLabel(deal)}</span>
          </div>

          <div className="mt-4 rounded-2xl border border-border/70 bg-card/80 p-4">
            <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="font-heading text-[2.2rem] font-semibold leading-none text-forest">
                {money(deal.sale, settings.currency)}
              </span>
              <span className="pb-1 text-sm text-muted-foreground line-through">
                {money(deal.original, settings.currency)}
              </span>
              {!expired && <DiscountBadge tone="butter">{discountPercent(deal)}% off</DiscountBadge>}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {unitPriceLabel(deal, settings.unit, settings.currency)} · {sizeLabel(deal)} package
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-sage/25 px-3 py-2">
              <Sparkles className="h-4 w-4 shrink-0 text-moss" strokeWidth={1.9} />
              <p className="text-xs text-forest">
                You save{" "}
                <strong className="font-semibold">{money(savings(deal), settings.currency)}</strong> (
                {discountPercent(deal)}% off the regular price).
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addToList}
                disabled={expired}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors",
                  expired
                    ? "cursor-not-allowed bg-muted text-muted-foreground"
                    : added || inList
                      ? "bg-sage/60 text-forest"
                      : "bg-forest text-cream hover:bg-forest/90",
                )}
              >
                {added || inList ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={2.4} /> On your list
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" strokeWidth={2.4} /> Add to grocery list
                  </>
                )}
              </button>
              <Link
                to="/grocery-list"
                className="inline-flex items-center gap-2 rounded-full border border-forest/25 px-5 py-2.5 text-sm font-semibold text-forest hover:bg-sage/30"
              >
                <ShoppingBasket className="h-4 w-4" strokeWidth={1.9} /> Open list
              </Link>
            </div>
            {expired && (
              <p className="mt-2 text-xs text-muted-foreground">
                This ad week has ended, so the deal can no longer be added.
              </p>
            )}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/70 bg-card/80 p-3.5">
              <p className="flex items-center gap-1.5 text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                <Info className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} /> Offer conditions
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-forest/80">{deal.conditions}</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card/80 p-3.5">
              <p className="flex items-center gap-1.5 text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} /> Valid until
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-forest/80">
                <Clock className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
                {longDate(deal.expiresOn)}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-forest/75">{deal.description}</p>
        </div>
      </div>

      <BotanicalDivider />

      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-border/70 bg-card/80 p-4">
          <SectionHeading eyebrow="Where it comes from" title="The store" />
          <div className="mt-3 flex items-center gap-3">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-border/60 bg-background">
              <StoreLogo store={store} size="md" />
            </div>
            <div className="min-w-0">
              <p className="font-heading text-base font-semibold text-forest">{store?.name}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">{store?.detail}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[0.72rem] text-muted-foreground">
            <Store className="h-3.5 w-3.5 text-moss" strokeWidth={1.9} />
            {store?.note}
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-butter/30 p-4">
          <p className="font-accent text-lg leading-none text-moss">Is it worth the trip?</p>
          <h2 className="mt-1 font-heading text-base font-semibold text-forest">Compare the whole basket</h2>
          <p className="mt-2 text-sm leading-relaxed text-forest/75">
            Add this to your list, then see which market wins on the full shop — {store?.name} is rarely cheapest
            on everything.
          </p>
          <Link
            to="/compare"
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-cream hover:bg-forest/90"
          >
            Compare prices
          </Link>
        </div>
      </section>

      {related.length > 0 && (
        <section>
          <SectionHeading
            eyebrow="Same shelf"
            title="More from this category"
            action={
              <Link to="/deals" search={{ category: deal.category }} className="text-sm font-semibold text-moss hover:text-forest">
                See all
              </Link>
            }
          />
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {related.map((item) => (
              <DealCard
                key={item.id}
                deal={item}
                currency={settings.currency}
                unitPref={settings.unit}
                showUnit={settings.showUnit}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}