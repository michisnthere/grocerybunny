import { cn } from "@/lib/utils";

export function BunnyMark({ className = "h-9 w-9" }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="20" fill="hsl(var(--forest))" />
      <ellipse cx="15.2" cy="11.6" rx="3" ry="7" fill="hsl(var(--cream))" transform="rotate(-9 15.2 11.6)" />
      <ellipse cx="24.8" cy="11.6" rx="3" ry="7" fill="hsl(var(--cream))" transform="rotate(9 24.8 11.6)" />
      <ellipse cx="15.2" cy="11.6" rx="1.2" ry="4.2" fill="hsl(var(--strawberry) / 0.55)" transform="rotate(-9 15.2 11.6)" />
      <ellipse cx="24.8" cy="11.6" rx="1.2" ry="4.2" fill="hsl(var(--strawberry) / 0.55)" transform="rotate(9 24.8 11.6)" />
      <circle cx="20" cy="24" r="8.4" fill="hsl(var(--cream))" />
      <circle cx="17.1" cy="22.6" r="1.15" fill="hsl(var(--forest))" />
      <circle cx="22.9" cy="22.6" r="1.15" fill="hsl(var(--forest))" />
      <path d="M18.5 26q1.5 1.5 3 0" stroke="hsl(var(--forest))" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M20.2 15.4q3.6-3.4 7.6-1.9-1.1 4.2-6.7 4.6z" fill="hsl(var(--sage))" />
    </svg>
  );
}

export function Logo({ className, compact = false, dark = false }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BunnyMark className="h-9 w-9 shrink-0" />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className={cn(
            "font-heading text-[1.05rem] font-semibold tracking-tight",
            dark ? "text-cream" : "text-forest",
          )}
        >
          Grocery Bunny
        </span>
        {!compact && (
          <span className={cn("mt-1 font-accent text-[0.95rem]", dark ? "text-sage" : "text-moss")}>
            deals from the garden
          </span>
        )}
      </span>
    </span>
  );
}

export function LeafSprig({ className }) {
  return (
    <svg viewBox="0 0 120 40" className={className} aria-hidden="true" fill="none">
      <path d="M4 30c22-16 48-20 78-14" stroke="hsl(var(--moss) / 0.45)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M22 25c-2-7 3-11 9-12 1 7-3 11-9 12z" fill="hsl(var(--sage) / 0.7)" />
      <path d="M44 18c-1-7 4-11 10-11 1 7-4 11-10 11z" fill="hsl(var(--sage) / 0.55)" />
      <path d="M68 14c0-7 5-10 11-9 0 7-5 10-11 9z" fill="hsl(var(--sage) / 0.7)" />
      <circle cx="96" cy="15" r="4" fill="hsl(var(--strawberry) / 0.75)" />
      <circle cx="96" cy="15" r="1.6" fill="hsl(var(--cream))" />
    </svg>
  );
}