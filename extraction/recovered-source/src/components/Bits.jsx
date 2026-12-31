import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Image } from "@/components/ui/image";

export const EMPTY_IMAGE =
  "https://media.base44.com/images/public/6b35a9394d62370af59e6d7f/b2878db62ceca222cdd27d723b4fecfa_generated_image.png";

export function SectionHeading({ eyebrow, title, description, action, className }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="font-accent text-lg leading-none text-moss">{eyebrow}</p>}
        <h2 className="mt-1 font-heading text-[1.35rem] font-semibold leading-tight tracking-tight text-forest">
          {title}
        </h2>
        {description && <p className="mt-1 max-w-xl text-sm leading-relaxed text-forest/70">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function BotanicalDivider({ className, dense = false }) {
  return (
    <div className={cn("flex items-center gap-3", className)} aria-hidden="true">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-border" />
      <svg viewBox="0 0 44 20" className={cn("text-moss/70", dense ? "h-3 w-6" : "h-4 w-9")} fill="none">
        <path d="M2 10h40" stroke="currentColor" strokeWidth="1" />
        <path d="M22 6c-1.4-3.4 1-5.6 3.4-5.6 0 3.4-1.2 5.6-3.4 5.6z" fill="hsl(var(--sage))" />
        <circle cx="22" cy="10" r="3.6" fill="hsl(var(--strawberry) / 0.75)" />
        <circle cx="22" cy="10" r="1.4" fill="hsl(var(--cream))" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-border to-border" />
    </div>
  );
}

export function StoreLogo({ store, size = "md", className }) {
  const sizes = {
    xs: "h-5 w-5 rounded-md text-[0.5rem]",
    sm: "h-8 w-8 rounded-lg text-[0.72rem]",
    md: "h-11 w-11 rounded-xl text-sm",
    lg: "h-16 w-16 rounded-2xl text-lg",
  };
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center font-heading font-semibold text-cream",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: store?.color ?? "hsl(var(--forest))" }}
      aria-hidden="true"
    >
      {store?.monogram ?? "?"}
    </span>
  );
}

const STATUS = {
  available: { label: "Available", dot: "bg-forest", box: "bg-sage/45 text-forest" },
  updating: { label: "Updating", dot: "bg-carrot", box: "bg-butter/60 text-forest" },
  unavailable: { label: "Unavailable", dot: "bg-strawberry", box: "bg-strawberry/25 text-forest" },
};

export function StatusBadge({ status = "available", className }) {
  const style = STATUS[status] ?? STATUS.available;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.68rem] font-semibold",
        style.box,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {style.label}
    </span>
  );
}

export function DiscountBadge({ children, tone = "strawberry", className }) {
  const tones = {
    strawberry: "bg-strawberry text-cream",
    carrot: "bg-carrot text-cream",
    butter: "bg-butter text-forest",
    forest: "bg-forest text-cream",
    sage: "bg-sage text-forest",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-wide",
        tones[tone] ?? tones.strawberry,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ title, description, action, image = EMPTY_IMAGE, compact = false }) {
  return (
    <div className="rounded-3xl border border-dashed border-moss/35 bg-card/60 px-6 py-10 text-center">
      {image && (
        <div className={cn("mx-auto overflow-hidden rounded-3xl", compact ? "h-24 w-24" : "h-36 w-36")}>
          <Image src={image} alt="" className="h-full w-full object-cover" fittingType="fill" />
        </div>
      )}
      <h3 className="mt-4 font-heading text-lg font-semibold text-forest">{title}</h3>
      {description && (
        <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function PrimaryLink({ to, params, children, className }) {
  return (
    <Link
      to={to}
      params={params}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-forest/90",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SecondaryLink({ to, params, children, className }) {
  return (
    <Link
      to={to}
      params={params}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full border border-forest/25 bg-card/80 px-5 py-2.5 text-sm font-semibold text-forest transition-colors hover:bg-sage/40",
        className,
      )}
    >
      {children}
    </Link>
  );
}