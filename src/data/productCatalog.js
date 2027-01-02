// Structured initial suggested product catalog for Grocery Bunny V1.
// This data is a starting suggestion list, not a mandatory product restriction.
// The household can select, remove, add, rename, and reorder products in the
// editable copy returned by createEditableProductCatalog().

export const PRODUCT_CATALOG_VERSION = "v1";

export const PRODUCT_CATALOG_CATEGORIES = [
  { id: "produce", label: "Produce", icon: "produce", sortOrder: 10 },
  {
    id: "meat-seafood",
    label: "Meat, poultry, and seafood",
    icon: "meat",
    sortOrder: 20,
  },
  { id: "dairy-eggs", label: "Dairy and eggs", icon: "dairy", sortOrder: 30 },
  { id: "bakery", label: "Bakery and bread", icon: "bakery", sortOrder: 40 },
  {
    id: "pantry",
    label: "Pantry and cooking essentials",
    icon: "pantry",
    sortOrder: 50,
  },
  {
    id: "frozen-foods",
    label: "Frozen foods",
    icon: "frozen",
    sortOrder: 60,
  },
  { id: "snacks", label: "Snacks and sweets", icon: "snacks", sortOrder: 70 },
  { id: "beverages", label: "Beverages", icon: "beverages", sortOrder: 80 },
  {
    id: "household-essentials",
    label: "Household essentials",
    icon: "household",
    sortOrder: 90,
  },
];

export const DEFAULT_PRODUCT_CATALOG_PRODUCTS = [
  // Produce
  { id: "produce-fruit", name: "Fruit", categoryId: "produce", sortOrder: 10 },
  {
    id: "produce-vegetables",
    name: "Vegetables",
    categoryId: "produce",
    sortOrder: 20,
  },
  {
    id: "produce-berries",
    name: "Berries",
    categoryId: "produce",
    sortOrder: 30,
  },
  {
    id: "produce-leafy-greens",
    name: "Leafy greens",
    categoryId: "produce",
    sortOrder: 40,
  },
  { id: "produce-apples", name: "Apples", categoryId: "produce", sortOrder: 50 },
  {
    id: "produce-avocados",
    name: "Avocados",
    categoryId: "produce",
    sortOrder: 60,
  },

  // Meat, poultry, and seafood
  {
    id: "meat-seafood-meat",
    name: "Meat",
    categoryId: "meat-seafood",
    sortOrder: 10,
  },
  {
    id: "meat-seafood-chicken",
    name: "Chicken",
    categoryId: "meat-seafood",
    sortOrder: 20,
  },
  {
    id: "meat-seafood-ground-beef",
    name: "Ground beef",
    categoryId: "meat-seafood",
    sortOrder: 30,
  },
  {
    id: "meat-seafood-salmon",
    name: "Salmon",
    categoryId: "meat-seafood",
    sortOrder: 40,
  },
  {
    id: "meat-seafood-shrimp",
    name: "Shrimp",
    categoryId: "meat-seafood",
    sortOrder: 50,
  },

  // Dairy and eggs
  {
    id: "dairy-eggs-milk",
    name: "Milk",
    categoryId: "dairy-eggs",
    sortOrder: 10,
  },
  {
    id: "dairy-eggs-eggs",
    name: "Eggs",
    categoryId: "dairy-eggs",
    sortOrder: 20,
  },
  {
    id: "dairy-eggs-greek-yogurt",
    name: "Greek yogurt",
    categoryId: "dairy-eggs",
    sortOrder: 30,
  },
  {
    id: "dairy-eggs-cheese",
    name: "Cheese",
    categoryId: "dairy-eggs",
    sortOrder: 40,
  },
  {
    id: "dairy-eggs-butter",
    name: "Butter",
    categoryId: "dairy-eggs",
    sortOrder: 50,
  },

  // Bakery and bread
  {
    id: "bakery-bread",
    name: "Bread",
    categoryId: "bakery",
    sortOrder: 10,
  },
  {
    id: "bakery-bagels",
    name: "Bagels",
    categoryId: "bakery",
    sortOrder: 20,
  },
  {
    id: "bakery-tortillas",
    name: "Tortillas",
    categoryId: "bakery",
    sortOrder: 30,
  },
  {
    id: "bakery-muffins",
    name: "Muffins",
    categoryId: "bakery",
    sortOrder: 40,
  },

  // Pantry and cooking essentials
  { id: "pantry-rice", name: "Rice", categoryId: "pantry", sortOrder: 10 },
  { id: "pantry-pasta", name: "Pasta", categoryId: "pantry", sortOrder: 20 },
  {
    id: "pantry-olive-oil",
    name: "Olive oil",
    categoryId: "pantry",
    sortOrder: 30,
  },
  {
    id: "pantry-canned-tomatoes",
    name: "Canned tomatoes",
    categoryId: "pantry",
    sortOrder: 40,
  },

  // Frozen foods
  {
    id: "frozen-foods-vegetables",
    name: "Frozen vegetables",
    categoryId: "frozen-foods",
    sortOrder: 10,
  },
  {
    id: "frozen-foods-fruit",
    name: "Frozen fruit",
    categoryId: "frozen-foods",
    sortOrder: 20,
  },
  {
    id: "frozen-foods-pizza",
    name: "Frozen pizza",
    categoryId: "frozen-foods",
    sortOrder: 30,
  },
  {
    id: "frozen-foods-ice-cream",
    name: "Ice cream",
    categoryId: "frozen-foods",
    sortOrder: 40,
  },

  // Snacks and sweets
  { id: "snacks-chips", name: "Chips", categoryId: "snacks", sortOrder: 10 },
  {
    id: "snacks-granola-bars",
    name: "Granola bars",
    categoryId: "snacks",
    sortOrder: 20,
  },
  { id: "snacks-nuts", name: "Nuts", categoryId: "snacks", sortOrder: 30 },
  {
    id: "snacks-popcorn",
    name: "Popcorn",
    categoryId: "snacks",
    sortOrder: 40,
  },
  {
    id: "snacks-cookies",
    name: "Cookies",
    categoryId: "snacks",
    sortOrder: 50,
  },

  // Beverages
  { id: "beverages-coffee", name: "Coffee", categoryId: "beverages", sortOrder: 10 },
  { id: "beverages-tea", name: "Tea", categoryId: "beverages", sortOrder: 20 },
  {
    id: "beverages-sparkling-water",
    name: "Sparkling water",
    categoryId: "beverages",
    sortOrder: 30,
  },
  { id: "beverages-juice", name: "Juice", categoryId: "beverages", sortOrder: 40 },

  // Household essentials
  {
    id: "household-essentials-toilet-paper",
    name: "Toilet paper",
    categoryId: "household-essentials",
    sortOrder: 10,
  },
  {
    id: "household-essentials-paper-towels",
    name: "Paper towels",
    categoryId: "household-essentials",
    sortOrder: 20,
  },
  {
    id: "household-essentials-laundry-detergent",
    name: "Laundry detergent",
    categoryId: "household-essentials",
    sortOrder: 30,
  },
  {
    id: "household-essentials-dish-soap",
    name: "Dish soap",
    categoryId: "household-essentials",
    sortOrder: 40,
  },
  {
    id: "household-essentials-trash-bags",
    name: "Trash bags",
    categoryId: "household-essentials",
    sortOrder: 50,
  },
];

export const DEFAULT_PRODUCT_CATALOG = {
  version: PRODUCT_CATALOG_VERSION,
  isSuggestionOnly: true,
  categories: PRODUCT_CATALOG_CATEGORIES,
  products: DEFAULT_PRODUCT_CATALOG_PRODUCTS,
};

export function createEditableProductCatalog() {
  return {
    version: PRODUCT_CATALOG_VERSION,
    isSuggestionOnly: true,
    categories: PRODUCT_CATALOG_CATEGORIES.map((category) => ({ ...category })),
    products: DEFAULT_PRODUCT_CATALOG_PRODUCTS.map((product) => ({
      ...product,
      isSuggested: true,
      isActive: true,
      isCustom: false,
    })),
  };
}
