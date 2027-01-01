export const RETAILER_OPTIONS = [
  { id: "marianos", name: "Mariano's", tone: "sage", icon: "leaf" },
  { id: "garden-fresh", name: "Garden Fresh Market", tone: "honey", icon: "sprig" },
  { id: "walmart", name: "Walmart", tone: "berry", icon: "tag" },
  { id: "target", name: "Target", tone: "sky", icon: "seasonal" },
];

export const CATEGORY_OPTIONS = [
  { id: "produce", label: "Produce", icon: "produce" },
  { id: "meat-seafood", label: "Meat and seafood", icon: "meat" },
  { id: "dairy-eggs", label: "Dairy and eggs", icon: "dairy" },
  { id: "bakery", label: "Bakery", icon: "bakery" },
  { id: "pantry", label: "Pantry", icon: "pantry" },
  { id: "frozen-foods", label: "Frozen foods", icon: "frozen" },
  { id: "snacks", label: "Snacks", icon: "snacks" },
  { id: "beverages", label: "Beverages", icon: "beverages" },
  { id: "household-essentials", label: "Household essentials", icon: "household" },
  { id: "personal-care", label: "Personal care", icon: "personal" },
];

export const PRODUCT_SUGGESTIONS = {
  produce: ["Berries", "Leafy greens", "Avocados", "Apples"],
  "meat-seafood": ["Chicken breast", "Ground beef", "Salmon", "Shrimp"],
  "dairy-eggs": ["Milk", "Greek yogurt", "Cheese", "Eggs"],
  bakery: ["Sourdough bread", "Bagels", "Tortillas", "Muffins"],
  pantry: ["Pasta", "Rice", "Olive oil", "Canned tomatoes"],
  "frozen-foods": ["Frozen vegetables", "Frozen fruit", "Pizza", "Ice cream"],
  snacks: ["Chips", "Granola bars", "Nuts", "Popcorn"],
  beverages: ["Coffee", "Tea", "Sparkling water", "Juice"],
  "household-essentials": ["Paper towels", "Laundry detergent", "Dish soap", "Trash bags"],
  "personal-care": ["Shampoo", "Toothpaste", "Body wash", "Vitamins"],
};

const retailerIds = new Set(RETAILER_OPTIONS.map((item) => item.id));
const categoryIds = new Set(CATEGORY_OPTIONS.map((item) => item.id));

export function createEmptyPreferences() {
  return {
    selectedRetailers: [],
    selectedCategories: [],
    productInterests: [],
  };
}

export function normalizePreferences(input) {
  const source = input && typeof input === "object" ? input : {};
  const selectedRetailers = [
    ...new Set(Array.isArray(source.selectedRetailers) ? source.selectedRetailers : []),
  ].filter((id) => retailerIds.has(id));

  const selectedCategories = [
    ...new Set(Array.isArray(source.selectedCategories) ? source.selectedCategories : []),
  ].filter((id) => categoryIds.has(id));

  const productInterests = [];
  const seenInterests = new Set();
  const rawInterests = Array.isArray(source.productInterests) ? source.productInterests : [];

  for (const item of rawInterests) {
    const categoryId = item?.categoryId;
    const label =
      typeof item?.label === "string"
        ? item.label.trim().replace(/\s+/g, " ").slice(0, 48)
        : "";

    if (!label || !categoryIds.has(categoryId)) continue;

    const key = `${categoryId}:${label.toLowerCase()}`;
    if (seenInterests.has(key)) continue;

    seenInterests.add(key);
    productInterests.push({ label, categoryId });
  }

  return { selectedRetailers, selectedCategories, productInterests };
}

export function clonePreferences(input) {
  return normalizePreferences(input);
}

export function getCategoryLabel(categoryId) {
  return CATEGORY_OPTIONS.find((item) => item.id === categoryId)?.label ?? "Grocery";
}
