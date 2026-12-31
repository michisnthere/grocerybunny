import { useState } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Flower2,
  Home,
  Scale,
  Search,
  Settings,
  ShoppingBasket,
  Store,
  Tag,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo, BunnyMark, LeafSprig } from "@/components/Brand";
import { useSettings } from "@/lib/settings";

const NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/deals", label: "Weekly Deals", icon: Tag },
  { to: "/grocery-list", label: "Grocery List", icon: ShoppingBasket },
  { to: "/compare", label: "Price Comparison", icon: Scale },
  { to: "/seasonal", label: "Seasonal Picks", icon: Flower2 },
  { to: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV = [NAV[0], NAV[1], NAV[2], NAV[3], NAV[4]];

const TITLES = {
  "/": "Home",
  "/deals": "Weekly Deals",
  "/grocery-list": "Grocery List",
  "/compare": "Price Comparison",
  "/seasonal": "Seasonal Picks",
  "/settings": "Settings",
  "/stores": "Store Selection",
};

function isActive(pathname, to) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

function pageTitle(pathname) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith("/deals/")) return "Deal Details";
  return "Grocery Bunny";
}

function NavLink({ item, pathname, onNavigate }) {
  const active = isActive(pathname, item.to);
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className={cn(
        "group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all",
        active
          ? "bg-forest text-cream shadow-[0_8px_20px_-12px_hsl(var(--forest)/0.9)]"
          : "text-forest/75 hover:bg-sage/35 hover:text-forest",
      )}
    >
      <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-cream" : "text-moss")} strokeWidth={1.7} />
      <span className="truncate">{item.label}</span>
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-butter" />}
    </Link>
  );
}

export default function Layout({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  useSettings();

  const submitSearch = (event) => {
    event.preventDefault();
    navigate({ to: "/deals", search: { search: query.trim() || undefined } });
  };

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-border/70 bg-cream/85 px-4 py-6 backdrop-blur lg:flex">
        <Link to="/" className="px-2">
          <Logo />
        </Link>

        <nav className="mt-8 flex flex-col gap-1">
          {NAV.map((item) => (
            <NavLink key={item.to} item={item} pathname={pathname} />
          ))}
        </nav>

        <div className="mt-6 rounded-2xl border border-border/70 bg-card/70 p-3.5">
          <Link
            to="/stores"
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm font-medium transition-colors",
              isActive(pathname, "/stores") ? "text-forest" : "text-forest/75 hover:text-forest",
            )}
          >
            <Store className="h-4 w-4 text-moss" strokeWidth={1.7} />
            Your stores
          </Link>
          <p className="mt-1 px-2 font-accent text-[0.95rem] leading-tight text-moss">
            four markets in the basket
          </p>
        </div>

        <div className="mt-auto pt-6">
          <LeafSprig className="h-10 w-full opacity-80" />
          <p className="mt-2 px-1 text-[0.7rem] leading-relaxed text-muted-foreground">
            Weekly ads gathered in one garden. Prices are sample data.
          </p>
        </div>
      </aside>

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
            <Link to="/" className="lg:hidden">
              <BunnyMark className="h-9 w-9" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="font-accent text-[0.95rem] leading-none text-moss">Grocery Bunny</p>
              <h1 className="mt-0.5 truncate font-heading text-[1.15rem] font-semibold text-forest">
                {pageTitle(pathname)}
              </h1>
            </div>

            <form onSubmit={submitSearch} className="hidden md:block">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-moss" strokeWidth={1.8} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Find a grocery deal..."
                  className="h-10 w-56 rounded-full border border-border bg-card/80 pl-9 pr-3 text-sm text-forest placeholder:text-muted-foreground/80 focus:border-moss focus:outline-none focus:ring-2 focus:ring-sage/60 lg:w-64"
                />
              </div>
            </form>

            <Link
              to="/deals"
              aria-label="Search deals"
              className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card/80 text-forest transition-colors hover:bg-sage/40 md:hidden"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </Link>
            <Link
              to="/settings"
              aria-label="Settings"
              className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card/80 text-forest transition-colors hover:bg-sage/40"
            >
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-16">{children}</main>

        <footer className="border-t border-border/70 bg-cream/70">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            <div>
              <Logo />
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
                A garden-kept grocery planner: weekly ads from the markets you choose, one list, and the
                cheapest basket worked out for you.
              </p>
            </div>
            <div>
              <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-forest">Explore</h3>
              <ul className="mt-3 space-y-2 text-sm text-forest/75">
                <li><Link to="/deals" className="hover:text-forest">Weekly Deals</Link></li>
                <li><Link to="/seasonal" className="hover:text-forest">Seasonal Picks</Link></li>
                <li><Link to="/compare" className="hover:text-forest">Price Comparison</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-forest">Your kitchen</h3>
              <ul className="mt-3 space-y-2 text-sm text-forest/75">
                <li><Link to="/grocery-list" className="hover:text-forest">Grocery List</Link></li>
                <li><Link to="/stores" className="hover:text-forest">Store Selection</Link></li>
                <li><Link to="/settings" className="hover:text-forest">Settings</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-forest">About the ads</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Deal prices, savings and store ads on this site are sample data for the design. Always check the
                shelf price at the store.
              </p>
              <Link to="/pipeline" className="mt-2 inline-flex text-sm font-medium text-moss hover:text-forest">
                Deal pipeline
              </Link>
            </div>
          </div>
          <div className="border-t border-border/60 px-4 pb-24 pt-4 text-center text-xs text-muted-foreground sm:px-6 lg:pb-4">
            © 2027 Grocery Bunny · Grown with care, priced with patience.
          </div>
        </footer>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-cream/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-between px-2 py-1.5">
          {MOBILE_NAV.map((item) => {
            const active = isActive(pathname, item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[0.62rem] font-medium transition-colors",
                  active ? "text-forest" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("h-5 w-5", active && "text-forest")} strokeWidth={active ? 2 : 1.6} />
                <span className="truncate">{item.label.split(" ")[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}