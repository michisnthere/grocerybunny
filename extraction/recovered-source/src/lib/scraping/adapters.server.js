// One adapter per store. Each knows only its own source shape: the rest of the
// pipeline (normalise → validate → save) never sees store-specific fields.
// A source is either the bundled sample feed (to prove the pipeline works) or a
// permitted public feed URL the owner configures. Nothing here bypasses logins,
// CAPTCHAs or access controls.

const marianosSample = {
  items: [
    {
      id: "mar-88121",
      title: "Organic Strawberries, 1 lb",
      brand: "Driscoll's",
      dept: "Fruits & Vegetables",
      price: "2.49",
      wasPrice: "4.99",
      size: "1 lb",
      promo: "Weekly special",
      endsOn: "2027-01-05",
      url: null,
    },
    {
      id: "mar-88402",
      title: "Honeycrisp Apples",
      brand: "Michigan grown",
      dept: "Fresh Produce",
      price: "1.99",
      wasPrice: "3.49",
      size: "1 lb",
      promo: "Save $1.50/lb",
      endsOn: "2027-01-05",
      url: null,
    },
    {
      id: "mar-90110",
      title: "Sourdough Boule",
      brand: "In-store bakery",
      dept: "Bakery",
      price: "3.99",
      wasPrice: "5.49",
      size: "1 ct",
      promo: "Baked fresh daily",
      endsOn: "2027-01-03",
      url: null,
    },
    {
      id: "mar-91233",
      title: "Atlantic Salmon Fillet",
      brand: "Seafood counter",
      dept: "Seafood",
      price: "9.99",
      wasPrice: "13.99",
      size: "1 lb",
      promo: "Fresh cut only",
      endsOn: "2027-01-05",
      url: null,
    },
  ],
};

const gardenFreshSample = {
  products: [
    {
      sku: "gf-2201",
      name: "Organic Baby Spinach",
      brand: "Earthbound Farm",
      department: "Greenhouse greens",
      salePrice: "2.99",
      listPrice: "4.49",
      packageSize: "5 oz",
      offer: "33% off",
      validThrough: "2027-01-04",
      photo: null,
      link: null,
    },
    {
      sku: "gf-2233",
      name: "Rainbow Carrots, bunch",
      brand: "Garden Fresh farms",
      department: "Root vegetables",
      salePrice: "1.79",
      listPrice: "2.49",
      packageSize: "1 bunch",
      offer: "Save $0.70",
      validThrough: "2027-01-04",
      photo: null,
      link: null,
    },
    {
      sku: "gf-2410",
      name: "Mandarins, 3 lb bag",
      brand: "Cuties",
      department: "Citrus",
      salePrice: "4.99",
      listPrice: "6.99",
      packageSize: "3 lb",
      offer: "Winter citrus week",
      validThrough: "2027-01-04",
      photo: null,
      link: null,
    },
    {
      sku: "gf-2502",
      name: "Wild Cod Fillets",
      brand: "Seafood counter",
      department: "Fish",
      salePrice: "7.99",
      listPrice: "10.99",
      packageSize: "1 lb",
      offer: "Fresh catch",
      validThrough: "2027-01-04",
      photo: null,
      link: null,
    },
  ],
};

const walmartSample = {
  results: [
    {
      itemId: "wm-104288",
      name: "Cage-Free Large Eggs, 12 ct",
      brand: "Great Value",
      categoryPath: "Dairy & Eggs",
      currentPrice: "3.48",
      wasPrice: "4.28",
      packSize: "12 ct",
      rollbackText: "Rollback",
      endDate: "2027-01-06",
      canonicalUrl: null,
    },
    {
      itemId: "wm-108811",
      name: "Chicken Thighs, Family Pack",
      brand: "Fresh poultry",
      categoryPath: "Meat & Poultry",
      currentPrice: "1.97",
      wasPrice: "2.68",
      packSize: "1 lb",
      rollbackText: "Save $0.71/lb",
      endDate: "2027-01-06",
      canonicalUrl: null,
    },
    {
      itemId: "wm-112209",
      name: "Kettle Chips, Sea Salt",
      brand: "Kettle Brand",
      categoryPath: "Snacks",
      currentPrice: "2.48",
      wasPrice: "3.98",
      packSize: "8.5 oz",
      rollbackText: "38% off",
      endDate: "2027-01-06",
      canonicalUrl: null,
    },
    {
      itemId: "wm-113450",
      name: "Frozen Wild Blueberries",
      brand: "Wild Harvest",
      categoryPath: "Frozen Foods",
      currentPrice: "3.49",
      wasPrice: "4.99",
      packSize: "16 oz",
      rollbackText: "Rollback",
      endDate: "2027-01-06",
      canonicalUrl: null,
    },
    {
      itemId: "wm-119999",
      name: "Holiday Gift Tin (price not published)",
      brand: "Store brand",
      categoryPath: "Seasonal",
      currentPrice: null,
      wasPrice: null,
      packSize: "1 ct",
      rollbackText: "See shelf price",
      endDate: "2027-01-06",
      canonicalUrl: null,
    },
  ],
};

const targetSample = {
  data: [
    {
      tcin: "87712345",
      product_description: { title: "Organic Whole Milk, 64 fl oz" },
      brand: "Organic Valley",
      category: "Dairy",
      price: { current_retail: 4.29, regular_retail: 5.49 },
      net_content: "64 fl oz",
      promotion_text: "Circle offer",
      offer_end_date: "2027-01-06",
      image_url: null,
      url: null,
    },
    {
      tcin: "87719880",
      product_description: { title: "Sharp Cheddar Block" },
      brand: "Tillamook",
      category: "Cheese",
      price: { current_retail: 4.99, regular_retail: 6.99 },
      net_content: "8 oz",
      promotion_text: "29% off",
      offer_end_date: "2027-01-05",
      image_url: null,
      url: null,
    },
    {
      tcin: "87720114",
      product_description: { title: "Plain Bagels, 6 ct" },
      brand: "Thomas'",
      category: "Bakery",
      price: { current_retail: 2.99, regular_retail: 4.29 },
      net_content: "6 ct",
      promotion_text: "Weekly deal",
      offer_end_date: "2027-01-06",
      image_url: null,
      url: null,
    },
    {
      tcin: "87722301",
      product_description: { title: "Dark Chocolate Sea Salt Bar" },
      brand: "Endangered Species",
      category: "Snacks",
      price: { current_retail: 2.99, regular_retail: 4.29 },
      net_content: "3 oz",
      promotion_text: "Save $1.30",
      offer_end_date: "2027-01-06",
      image_url: null,
      url: null,
    },
  ],
};

export const adapters = {
  marianos: {
    id: "marianos",
    label: "Mariano's",
    sample: () => marianosSample,
    extract(payload) {
      const items = Array.isArray(payload) ? payload : (payload?.items ?? []);
      return items.map((item) => ({
        product_name: item.title,
        brand: item.brand,
        category: item.dept,
        regular_price: item.wasPrice,
        sale_price: item.price,
        size: item.size,
        promotion_description: item.promo,
        expiration_date: item.endsOn,
        image_url: item.image,
        source_url: item.url,
        external_id: item.id,
      }));
    },
  },
  "garden-fresh": {
    id: "garden-fresh",
    label: "Garden Fresh",
    sample: () => gardenFreshSample,
    extract(payload) {
      const items = Array.isArray(payload) ? payload : (payload?.products ?? []);
      return items.map((item) => ({
        product_name: item.name,
        brand: item.brand,
        category: item.department,
        regular_price: item.listPrice,
        sale_price: item.salePrice,
        size: item.packageSize,
        promotion_description: item.offer,
        expiration_date: item.validThrough,
        image_url: item.photo,
        source_url: item.link,
        external_id: item.sku,
      }));
    },
  },
  walmart: {
    id: "walmart",
    label: "Walmart",
    sample: () => walmartSample,
    extract(payload) {
      const items = Array.isArray(payload) ? payload : (payload?.results ?? []);
      return items.map((item) => ({
        product_name: item.name,
        brand: item.brand,
        category: item.categoryPath,
        regular_price: item.wasPrice,
        sale_price: item.currentPrice,
        size: item.packSize,
        promotion_description: item.rollbackText,
        expiration_date: item.endDate,
        image_url: item.thumbnail,
        source_url: item.canonicalUrl,
        external_id: item.itemId,
      }));
    },
  },
  target: {
    id: "target",
    label: "Target",
    sample: () => targetSample,
    extract(payload) {
      const items = Array.isArray(payload) ? payload : (payload?.data ?? []);
      return items.map((item) => ({
        product_name: item.product_description?.title ?? item.title,
        brand: item.brand,
        category: item.category,
        regular_price: item.price?.regular_retail,
        sale_price: item.price?.current_retail,
        size: item.net_content,
        promotion_description: item.promotion_text,
        expiration_date: item.offer_end_date,
        image_url: item.image_url,
        source_url: item.url,
        external_id: item.tcin,
      }));
    },
  },
};

export async function collect(storeId, source) {
  const adapter = adapters[storeId];
  if (!adapter) throw new Error(`No adapter for store ${storeId}`);

  if (source.kind === "sample") return adapter.extract(adapter.sample());

  if (source.kind === "url" && source.feed_url) {
    const response = await fetch(source.feed_url, {
      headers: {
        accept: "application/json",
        "user-agent": "GroceryBunnyBot/1.0 (weekly ad verification; contact via site)",
      },
    });
    if (!response.ok) throw new Error(`source responded ${response.status}`);
    const payload = await response.json();
    return adapter.extract(payload);
  }

  throw new Error("no permitted source configured");
}