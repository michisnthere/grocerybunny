import { Link } from "@tanstack/react-router";
import { Clock, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { STORES, CATEGORIES } from "@/data/grocery";
import { money, unitPriceLabel, shortDate, sizeLabel } from "@/lib/format";
import FoodIcon, { tintClass } from "@/components/FoodIcon";
import { DiscountBadge, StoreLogo } from "@/components/Bits";

export const TODAY = "2026-12-31";

export default function DealCard({ deal, currency = "USD", unitPref = "lb", showUnit = true }) {
  const store = STORES.find((item) => item.id === deal.storeId);
  const category = CATEGORIES.find((item) => item.id === deal.category);
  const expired = deal.expiresOn < TODAY;
  const daysOut = Math.round((new Date(deal.expiresOn) - new Date(TODAY)) / 86400000);
  const soon = !expired && daysOut <= 2;

  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-border/70 bg-card/90 transition-all",
        expired ? "opacity-70" : "hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-28px_hsl(var(--forest)/0.8)]",
      )}
    >
      <Link to="/deals/$dealId" params={{ dealId: deal.id }} className="relative block">
        <div
          className={cn(
            "relative grid h-32 place-items-center overflow-hidden sm:h-36",
            tintClass(category?.tint),
          )}
        >
          <span className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-cream/40" />
          <span className="pointer-events-none absolute -bottom-10 -left-6 h-24 w-24 rounded-full bg-cream/30" />
          <FoodIcon name={category?.icon} className="relative h-14 w-14 text-forest/65" strokeWidth={1.2} />
        </div>
        <span className="absolute left-2.5 top-2.5">
          {expired ? (
            <DiscountBadge tone="sage">Expired</DiscountBadge>
          ) : (
            <DiscountBadge tone={deal.featured ? "strawberry" : "forest"}>{deal.badge}</DiscountBadge>
          )}
        </span>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col p-3.5">
        <p className="truncate text-[0.68rem] uppercase tracking-wide text-muted-foreground">{deal.brand}</p>
        <Link
          to="/deals/$dealId"
          params={{ dealId: deal.id }}
          className="mt-0.5 block h-[2.7em] overflow-hidden font-heading text-[0.98rem] font-semibold leading-[1.35] text-forest hover:underline"
        >
          {deal.name}
        </Link>

        <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[0.72rem] text-muted-foreground">
          <StoreLogo store={store} size="xs" />
          <span className="truncate">{store?.name}</span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-end gap-x-2 gap-y-0.5">
          <span className="font-heading text-xl font-semibold leading-none text-forest">
            {money(deal.sale, currency)}
          </span>
          <span className="text-xs text-muted-foreground line-through">{money(deal.original, currency)}</span>
          <span className="text-[0.68rem] text-muted-foreground">{sizeLabel(deal)}</span>
        </div>
        {showUnit && (
          <p className="mt-1 text-[0.72rem] text-muted-foreground">
            {unitPriceLabel(deal, unitPref, currency)}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[0.7rem]",
              soon ? "font-medium text-carrot" : "text-muted-foreground",
            )}
          >
            <Clock className="h-3 w-3" strokeWidth={1.8} />
            {expired ? "Ended" : soon ? `Ends ${shortDate(deal.expiresOn)}` : `Through ${shortDate(deal.expiresOn)}`}
          </span>
          <Link
            to="/deals/$dealId"
            params={{ dealId: deal.id }}
            className="rounded-full bg-forest/10 px-3 py-1 text-[0.72rem] font-semibold text-forest transition-colors hover:bg-forest hover:text-cream"
          >
            View deal
          </Link>
        </div>
      </div>
    </article>
  );
}

export function DealRow({ deal, currency = "USD" }) {
  const store = STORES.find((item) => item.id === deal.storeId);
  const category = CATEGORIES.find((item) => item.id === deal.category);
  return (
    <Link
      to="/deals/$dealId"
      params={{ dealId: deal.id }}
      className="flex min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card/80 p-2.5 transition-colors hover:bg-sage/25"
    >
      <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl", tintClass(category?.tint))}>
        <FoodIcon name={category?.icon} className="h-6 w-6 text-forest/70" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-forest">{deal.name}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
          <Store className="h-3 w-3" strokeWidth={1.8} />
          {store?.name} · {sizeLabel(deal)}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-heading text-base font-semibold text-forest">{money(deal.sale, currency)}</span>
        <span className="block text-[0.65rem] text-muted-foreground line-through">
          {money(deal.original, currency)}
        </span>
      </span>
    </Link>
  );
}