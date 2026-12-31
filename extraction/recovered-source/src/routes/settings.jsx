import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Check,
  Flower2,
  Info,
  RefreshCw,
  Scale,
  ShoppingBasket,
  Store,
  Tag,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Image } from "@/components/ui/image";
import { Logo, BunnyMark } from "@/components/Brand";
import { BotanicalDivider, SectionHeading, StatusBadge, StoreLogo } from "@/components/Bits";
import { CATEGORIES, HERO_IMAGE, STORES } from "@/data/grocery";
import { CURRENCIES, UNIT_OPTIONS } from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useStored } from "@/lib/useStored";
import { DEFAULT_STORES } from "@/data/grocery";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — Grocery Bunny" }] }),
  component: SettingsPage,
});

const THEMES = [
  {
    id: "garden",
    name: "Garden",
    blurb: "Sage and forest, the original.",
    swatches: ["#2F5D46", "#A8BFA0", "#FBF7EE", "#E4737F"],
  },
  {
    id: "butter",
    name: "Butter",
    blurb: "Warmer paper, softer greens.",
    swatches: ["#2F5D46", "#F2D18B", "#FDF6E3", "#E58B4A"],
  },
  {
    id: "blush",
    name: "Blush",
    blurb: "A pinker page for the holidays.",
    swatches: ["#2F5D46", "#F0C9C4", "#FBEFEC", "#C6B8E0"],
  },
];

const STEPS = [
  { icon: Store, title: "Select stores", text: "Choose the markets you actually shop." },
  { icon: Tag, title: "Browse deals", text: "Every weekly ad, filtered to your basket." },
  { icon: ShoppingBasket, title: "Build the list", text: "Check off the household shop by category." },
  { icon: Scale, title: "Compare prices", text: "See which market wins on the full basket." },
];

function SettingsPage() {
  const { settings, update } = useSettings();
  const [selected] = useStored("gb.stores.v1", DEFAULT_STORES);
  const picked = STORES.filter((store) => selected.includes(store.id));

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-border/70 bg-cream/60 p-5 sm:p-7">
        <p className="font-accent text-lg text-moss">Make it yours</p>
        <h1 className="mt-1 font-heading text-[1.9rem] font-semibold leading-tight tracking-tight text-forest sm:text-[2.3rem]">
          Settings
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-forest/75">
          Theme, currency, units and the way prices are shown. Everything is saved on this device as you change it.
        </p>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/80 p-4 sm:p-5">
        <SectionHeading eyebrow="Look and feel" title="Theme" description="The same garden, three papers." />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => update({ theme: theme.id })}
                className={cn(
                  "rounded-2xl border p-3 text-left transition-all",
                  active
                    ? "border-forest bg-sage/25 ring-2 ring-forest/25"
                    : "border-border bg-background hover:border-moss/50",
                )}
              >
                <span className="flex gap-1">
                  {theme.swatches.map((color) => (
                    <span
                      key={color}
                      className="h-6 flex-1 rounded-md"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
                <span className="mt-2 flex items-center gap-1.5">
                  <span className="font-heading text-sm font-semibold text-forest">{theme.name}</span>
                  {active && <Check className="h-3.5 w-3.5 text-moss" strokeWidth={3} />}
                </span>
                <span className="mt-0.5 block text-[0.72rem] text-muted-foreground">{theme.blurb}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-border/70 bg-card/80 p-4 sm:p-5">
          <SectionHeading
            eyebrow="Store preferences"
            title="Markets in your basket"
            action={
              <Link to="/stores" className="text-xs font-semibold text-moss hover:text-forest">
                Edit
              </Link>
            }
          />
          <ul className="mt-3 space-y-2">
            {STORES.map((store) => {
              const active = selected.includes(store.id);
              return (
                <li
                  key={store.id}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-2.5 py-2",
                    active ? "border-forest/25 bg-sage/25" : "border-border bg-background",
                  )}
                >
                  <StoreLogo store={store} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-forest">{store.name}</span>
                    <span className="block truncate text-[0.68rem] text-muted-foreground">{store.note}</span>
                  </span>
                  <StatusBadge status={store.status} />
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[0.7rem] text-muted-foreground">
            {picked.length} of {STORES.length} markets selected.
          </p>
        </section>

        <section className="rounded-2xl border border-border/70 bg-card/80 p-4 sm:p-5">
          <SectionHeading eyebrow="Comparison preferences" title="How prices are shown" />
          <div className="mt-3 space-y-2">
            {[
              {
                key: "highlightLowest",
                title: "Highlight the lowest price",
                text: "Marks the cheapest market on every comparison row.",
              },
              {
                key: "showUnit",
                title: "Show unit prices",
                text: "Adds price per ounce or pound on deal cards.",
              },
              {
                key: "showSavings",
                title: "Show savings panels",
                text: "Keeps the estimated savings cards on the dashboard.",
              },
            ].map((option) => (
              <div
                key={option.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-forest">{option.title}</p>
                  <p className="text-[0.7rem] leading-relaxed text-muted-foreground">{option.text}</p>
                </div>
                <Switch
                  checked={Boolean(settings[option.key])}
                  onCheckedChange={(value) => update({ [option.key]: value })}
                  className="mt-0.5 shrink-0 data-[state=checked]:bg-forest"
                />
              </div>
            ))}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1 block text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                Currency
              </span>
              <select
                value={settings.currency}
                onChange={(event) => update({ currency: event.target.value })}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-forest focus:border-moss focus:outline-none"
              >
                {Object.entries(CURRENCIES).map(([code, info]) => (
                  <option key={code} value={code}>
                    {info.symbol} {code} — {info.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block min-w-0">
              <span className="mb-1 block text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                Unit preference
              </span>
              <select
                value={settings.unit}
                onChange={(event) => update({ unit: event.target.value })}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-forest focus:border-moss focus:outline-none"
              >
                {UNIT_OPTIONS.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-moss" strokeWidth={2} />
            Currency amounts are converted at approximate sample rates, since all prices here are sample data.
          </p>
        </section>
      </div>

      <section className="rounded-2xl border border-border/70 bg-sage/20 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-accent text-lg leading-none text-moss">Deal freshness</p>
            <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Data refresh status</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 text-[0.72rem] font-medium text-forest">
            <RefreshCw className="h-3.5 w-3.5 text-moss" strokeWidth={2} />
            Last refreshed today, 6:12 AM
          </span>
        </div>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STORES.map((store) => (
            <li key={store.id} className="rounded-xl border border-border/70 bg-card/80 px-3 py-2">
              <span className="flex items-center gap-1.5">
                <StoreLogo store={store} size="xs" />
                <span className="truncate text-[0.8rem] font-medium text-forest">{store.name}</span>
              </span>
              <span className="mt-1 block">
                <StatusBadge status={store.status} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      <BotanicalDivider />

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-border/70 bg-card/80 p-4 sm:p-5">
          <div className="flex items-start gap-4">
            <div className="min-w-0">
              <Logo />
              <p className="mt-3 text-sm leading-relaxed text-forest/75">
                Grocery Bunny keeps the weekly ads from the Illinois markets a family actually shops, so the list,
                the prices and the savings all live in one calm place instead of five browser tabs.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {CATEGORIES.slice(0, 6).map((category) => (
                  <span
                    key={category.id}
                    className="rounded-full bg-sage/30 px-2.5 py-1 text-[0.68rem] font-medium text-forest"
                  >
                    {category.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="hidden h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-border/70 sm:block">
              <Image src={HERO_IMAGE} alt="Grocery Bunny mascot" className="h-full w-full object-cover" />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-butter/30 p-4 sm:p-5">
          <p className="font-accent text-lg leading-none text-moss">How it works</p>
          <h2 className="mt-1 font-heading text-lg font-semibold text-forest">Four steps, every week</h2>
          <ol className="mt-3 space-y-2.5">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li key={step.title} className="flex items-start gap-2.5">
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-card/80 text-forest">
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                    <span className="absolute -left-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-forest text-[0.55rem] font-semibold text-cream">
                      {index + 1}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-forest">{step.title}</span>
                    <span className="block text-[0.72rem] leading-relaxed text-forest/70">{step.text}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/70 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-heading text-sm font-semibold uppercase tracking-wide text-forest">
          <Flower2 className="h-4 w-4 text-moss" strokeWidth={1.9} /> Data attribution
        </h2>
        <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">
          Weekly ad prices are gathered from Mariano's, Garden Fresh, Walmart and Target circulars for Illinois
          stores. On this site every price, discount, store note and savings figure is sample data for the design,
          not a live feed. Always confirm the shelf price and the printed ad before you shop.
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[0.7rem] text-muted-foreground">
          <BunnyMark className="h-4 w-4" /> Grocery Bunny · made for households across Illinois.
        </p>
      </section>
    </div>
  );
}