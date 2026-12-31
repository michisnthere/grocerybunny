import {
  Apple,
  Beef,
  CookingPot,
  Cookie,
  Croissant,
  CupSoda,
  Fish,
  Flower2,
  Milk,
  PartyPopper,
  Salad,
  Scale,
  ShoppingBasket,
  Snowflake,
  Tag,
  Wheat,
  Citrus,
  Carrot,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS = {
  Apple,
  Beef,
  CookingPot,
  Cookie,
  Croissant,
  CupSoda,
  Fish,
  Flower2,
  Milk,
  PartyPopper,
  Salad,
  Scale,
  ShoppingBasket,
  Snowflake,
  Tag,
  Wheat,
  Citrus,
  Carrot,
};

export const TINTS = {
  sage: "bg-sage/45",
  butter: "bg-butter/55",
  blush: "bg-blush",
  lavender: "bg-lavender/55",
  carrot: "bg-carrot/35",
  strawberry: "bg-strawberry/30",
};

export function tintClass(tint) {
  return TINTS[tint] ?? TINTS.sage;
}

export default function FoodIcon({ name, className = "h-6 w-6", strokeWidth = 1.5 }) {
  const Icon = ICONS[name] ?? ShoppingBasket;
  return <Icon className={className} strokeWidth={strokeWidth} />;
}

export function IconTile({ name, tint = "sage", size = "md", className }) {
  const sizes = {
    sm: "h-9 w-9 rounded-xl",
    md: "h-12 w-12 rounded-2xl",
    lg: "h-16 w-16 rounded-3xl",
  };
  const iconSizes = { sm: "h-4 w-4", md: "h-6 w-6", lg: "h-8 w-8" };
  return (
    <span className={cn("grid shrink-0 place-items-center text-forest", sizes[size], tintClass(tint), className)}>
      <FoodIcon name={name} className={iconSizes[size]} />
    </span>
  );
}