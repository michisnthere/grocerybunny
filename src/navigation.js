export const primaryNavigation = [
  {
    to: "/",
    end: true,
    label: "Dashboard",
    shortLabel: "Dashboard",
    icon: "home",
    hint: "Your weekly overview",
    overline: "Your weekly garden",
  },
  {
    to: "/preferences",
    label: "My Preferences",
    shortLabel: "Preferences",
    icon: "sliders",
    hint: "Stores and categories",
    overline: "Make it yours",
  },
  {
    to: "/deals",
    label: "My Deals",
    shortLabel: "Deals",
    icon: "tag",
    hint: "Your generated finds",
    overline: "Fresh from the market",
  },
  {
    to: "/collections",
    label: "Saved Collections",
    shortLabel: "Saved",
    icon: "bookmark",
    hint: "Saved snapshots in this browser",
    overline: "Kept close",
  },
];

export const upcomingNavigation = [
  {
    label: "Grocery Lists",
    icon: "list",
    hint: "Your weekly shopping list",
  },
  {
    label: "Price Comparison",
    icon: "compare",
    hint: "Compare store prices",
  },
  {
    label: "Seasonal Picks",
    icon: "seasonal",
    hint: "In-season inspiration",
  },
];

export function getCurrentNavigationItem(pathname) {
  return (
    primaryNavigation.find((item) =>
      item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`),
    ) ?? null
  );
}
