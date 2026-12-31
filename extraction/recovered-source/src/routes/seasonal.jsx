import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Leaf, PartyPopper, Plus, Sparkles } from "lucide-react";
import { Image } from "@/components/ui/image";
import DealCard, { TODAY } from "@/components/DealCard";
import { BotanicalDivider, DiscountBadge, EmptyState, SectionHeading, StoreLogo } from "@/components/Bits";
import FoodIcon, { IconTile, tintClass } from "@/components/FoodIcon";
import { DEALS, SEASONAL, SEASONAL_IMAGE, STORES } from "@/data/grocery";
import { useSettings } from "@/lib/settings";
import { money, shortDate, sizeLabel, unitPriceLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/seasonal")({
  head: () => ({ meta: [{ title: "Seasonal Picks — Grocery Bunny" }] }),
  component: SeasonalPage,
});

function SeasonalPage() {
  const { settings } = useSettings();
  const seasonalDeals = DEALS.filter((deal) => deal.seasonal && deal.expiresOn >= TODAY);
  const holidayDeals = DEALS.filter((deal) => deal.holiday && deal.expiresOn >= TODAY);
  const featured = DEALS.find((deal) => deal.id === SEASONAL.featuredId);
  const featuredStore = featured ? STORES.find((store) => store.id === featured.storeId) : null;

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-[2rem] border border-border/70">
        <Image
          src={SEASONAL_IMAGE}
          alt="Watercolor winter market harvest of citrus, greens and root vegetables"
          className="absolute inset-0 h-full w-full object-cover"
          fittingType="fill"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-forest/92 via-forest/75 to-forest/25" />
        <div className="relative max-w-xl p-6 sm:p-9">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-cream/20 px-3 py-1 text-[0.7rem] font-semibold uppercase tracking-wide text-cream backdrop-blur">
            <Leaf className="h-3.5 w-3.5" strokeWidth={2} /> {SEASONAL.season} collection
          </p>
          <h1 className="mt-3 font-heading text-[2rem] font-semibold leading-[1.1] tracking-tight text-cream sm:text-[2.5rem]">
            {SEASONAL.title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-cream/85">{SEASONAL.blurb}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cream/20 px-3 py-1.5 text-[0.72rem] font-medium text-cream">
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.9} />
              {shortDate(SEASONAL.period.start)} – {shortDate(SEASONAL.period.end)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-butter px-3 py-1.5 text-[0.72rem] font-semibold text-forest">
              {seasonalDeals.length} seasonal deals
            </span>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading
          eyebrow="What is good right now"
          title="Seasonal collections"
          description="Four corners of the winter market, chosen for households cooking most nights."
        />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SEASONAL.categories.map((category) => (
            <div
              key={category.id}
              className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border/70 bg-card/80 p-4"
            >
              <IconTile name={category.icon} tint={category.tint} />
              <h3 className="font-heading text-[0.98rem] font-semibold text-forest">{category.title}</h3>
              <p className="text-[0.8rem] leading-relaxed text-muted-foreground">{category.blurb}</p>
            </div>
          ))}
        </div>
      </section>

      {featured && (
        <section className="overflow-hidden rounded-[2rem] border border-border/70 bg-card/80">
          <div className="grid gap-0 md:grid-cols-[0.85fr_1.15fr]">
            <div className={cn("relative grid min-h-[220px] place-items-center", tintClass("carrot"))}>
              <FoodIcon name="Citrus" className="h-24 w-24 text-forest/60" strokeWidth={1} />
              <span className="absolute left-3 top-3">
                <DiscountBadge tone="forest">Featured pick</DiscountBadge>
              </span>
            </div>
            <div className="min-w-0 p-5 sm:p-7">
              <p className="font-accent text-lg leading-none text-moss">The bunny's favourite this week</p>
              <h2 className="mt-1 font-heading text-2xl font-semibold text-forest">{featured.name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-forest/75">{featured.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sage/35 px-3 py-1.5 text-[0.72rem] font-medium text-forest">
                  <StoreLogo store={featuredStore} size="xs" />
                  {featuredStore?.name}
                </span>
                <span className="text-[0.72rem] text-muted-foreground">
                  {sizeLabel(featured)} · {unitPriceLabel(featured, settings.unit, settings.currency)}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-1">
                <span className="font-heading text-3xl font-semibold leading-none text-forest">
                  {money(featured.sale, settings.currency)}
                </span>
                <span className="pb-1 text-sm text-muted-foreground line-through">
                  {money(featured.original, settings.currency)}
                </span>
                <DiscountBadge tone="butter">{featured.badge}</DiscountBadge>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to="/deals/$dealId"
                  params={{ dealId: featured.id }}
                  className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream hover:bg-forest/90"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.4} /> View the deal
                </Link>
                <Link
                  to="/seasonal"
                  className="inline-flex items-center gap-2 rounded-full border border-forest/25 px-5 py-2.5 text-sm font-semibold text-forest hover:bg-sage/30"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.9} /> More seasonal picks
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <section>
        <SectionHeading
          eyebrow="From the garden"
          title="Seasonal produce"
          description="Fruit and vegetables at their best in the winter market."
          action={<DiscountBadge tone="sage">{seasonalDeals.length} deals</DiscountBadge>}
        />
        {seasonalDeals.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {seasonalDeals.map((deal) => (
              <DealCard
                key={deal.id}
                deal={deal}
                currency={settings.currency}
                unitPref={settings.unit}
                showUnit={settings.showUnit}
              />
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              title="Nothing in season just yet"
              description="Between seasons the shelf goes quiet. Check back when the next collection opens."
            />
          </div>
        )}
      </section>

      <BotanicalDivider />

      <section>
        <SectionHeading
          eyebrow="Holiday collections"
          title="For the table this month"
          description="Short runs around the holidays, priced while the ad week lasts."
        />
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {SEASONAL.holidays.map((holiday) => (
            <div
              key={holiday.id}
              className={cn(
                "flex min-w-0 items-start gap-3 rounded-2xl border border-border/70 p-4",
                holiday.tint === "strawberry" ? "bg-strawberry/15" : "bg-lavender/25",
              )}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-card/80 text-forest">
                <FoodIcon name={holiday.icon} className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <h3 className="font-heading text-[0.98rem] font-semibold text-forest">{holiday.title}</h3>
                <p className="mt-0.5 text-[0.8rem] leading-relaxed text-forest/75">{holiday.blurb}</p>
                <p className="mt-1 inline-flex items-center gap-1 text-[0.68rem] font-medium text-moss">
                  <PartyPopper className="h-3 w-3" strokeWidth={2} />
                  {holiday.dates}
                </p>
              </div>
            </div>
          ))}
        </div>

        {holidayDeals.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {holidayDeals.map((deal) => (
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
      </section>

      <p className="rounded-full bg-sage/25 px-4 py-2 text-center text-[0.72rem] text-forest/70">
        Seasonal collections, dates and prices are sample data for the design.
      </p>
    </div>
  );
}