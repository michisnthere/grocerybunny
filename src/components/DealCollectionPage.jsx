import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CATEGORY_OPTIONS,
  RETAILER_OPTIONS,
  getCategoryLabel,
} from "../preferences/preferencesData.js";
import { loadLatestDemoCollection } from "../deals/demoCollectionStore.js";
import {
  findSavedCollectionBySourceId,
  saveGeneratedCollection,
} from "../collections/savedCollectionsService.js";
import {
  COLLECTION_FILTER_DEFAULTS,
  GROUP_OPTIONS,
  PRICE_FILTER_OPTIONS,
  SAVINGS_FILTER_OPTIONS,
  SORT_OPTIONS,
  filterDealCollection,
  getCollectionSummary,
  groupDealCollection,
  sortDealCollection,
} from "../deals/dealCollection.js";
import { formatCount } from "../deals/dealFormatting.js";
import DealCard from "./DealCard.jsx";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";

const retailerById = new Map(RETAILER_OPTIONS.map((item) => [item.id, item]));
const categoryById = new Map(CATEGORY_OPTIONS.map((item) => [item.id, item]));

function DemoNotice() {
  return (
    <aside className="demo-notice" aria-label="Demo data notice">
      <span className="demo-notice__icon" aria-hidden="true">
        <Icon name="tag" size={17} />
      </span>
      <div>
        <strong>Demo data only — not live offers.</strong>
        <span>
          These are local sample products with sample prices. They are not verified retailer
          offers and do not reflect current store availability.
        </span>
      </div>
    </aside>
  );
}

function CollectionSummary({ collection, deals, unreliableCount }) {
  const summary = getCollectionSummary(deals);
  const { preferences } = collection;
  const prefRetailers = (preferences.selectedRetailers ?? [])
    .map((id) => retailerById.get(id)?.name)
    .filter(Boolean);
  const prefCategories = (preferences.selectedCategories ?? [])
    .map((id) => categoryById.get(id)?.label)
    .filter(Boolean);
  const prefInterests = (preferences.productInterests ?? []).map((interest) => interest.label);

  return (
    <section className="collection-summary" aria-labelledby="collection-summary-heading">
      <div className="collection-summary__head">
        <div>
          <p className="eyebrow">Collection summary</p>
          <h2 id="collection-summary-heading">
            {formatCount(summary.totalCount, "on-sale demo deal")} in this basket.
          </h2>
        </div>
        <Link to="/preferences" className="text-link">
          Edit Preferences
          <Icon name="arrow" size={15} />
        </Link>
      </div>

      <div className="collection-stat-row">
        <div className="collection-stat">
          <strong>{summary.totalCount}</strong>
          <span>demo deals</span>
        </div>
        <div className="collection-stat">
          <strong>{summary.retailerCount}</strong>
          <span>{summary.retailerCount === 1 ? "retailer" : "retailers"}</span>
        </div>
        <div className="collection-stat">
          <strong>{summary.categoryCount}</strong>
          <span>{summary.categoryCount === 1 ? "category" : "categories"}</span>
        </div>
      </div>

      <div className="collection-summary__groups">
        <div className="collection-summary__group">
          <span className="collection-summary__label">Retailers in this collection</span>
          <ul className="deal-chip-list">
            {summary.retailers.map((retailer) => (
              <li key={retailer.key} className={`deal-chip deal-chip--${retailer.tone}`}>
                <span className="deal-chip__icon" aria-hidden="true">
                  <Icon name={retailer.icon} size={15} />
                </span>
                {retailer.title}
                <span className="deal-chip__count">{retailer.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="collection-summary__group">
          <span className="collection-summary__label">Categories in this collection</span>
          <ul className="deal-chip-list">
            {summary.categories.map((category) => (
              <li key={category.key} className="deal-chip deal-chip--category">
                <span className="deal-chip__icon" aria-hidden="true">
                  <Icon name={category.icon} size={15} />
                </span>
                {category.title}
                <span className="deal-chip__count">{category.count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(prefRetailers.length > 0 || prefCategories.length > 0 || prefInterests.length > 0) && (
        <p className="collection-summary__prefs">
          <strong>Your saved preferences:</strong>{" "}
          {[prefRetailers.join(", "), prefCategories.join(", "), prefInterests.join(", ")]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      <div className="collection-summary__meta">
        <span className="status-badge">
          <Icon name="tag" size={14} />
          {formatCount(summary.totalCount, "on-sale demo deal")}
        </span>
        <span>Ranked by preference relevance first, then sample savings and price.</span>
      </div>

      {unreliableCount > 0 && (
        <p className="collection-summary__incomplete">
          <Icon name="leaf" size={14} />
          <span>
            {formatCount(unreliableCount, "demo deal")} {unreliableCount === 1 ? "has" : "have"}{" "}
            no reliable sample regular price. {unreliableCount === 1 ? "It shows" : "They show"}{" "}
            no regular price and no savings comparison.
          </span>
        </p>
      )}
    </section>
  );
}

export function SaveCollectionAction({ collection }) {
  const [savedCollection, setSavedCollection] = useState(() =>
    findSavedCollectionBySourceId(collection.id),
  );
  const [message, setMessage] = useState("");

  function handleSave() {
    const result = saveGeneratedCollection(collection);

    if (!result.ok) {
      setMessage("This collection has no on-sale demo deals to save.");
      return;
    }

    setSavedCollection(result.collection);
    setMessage(
      result.duplicate
        ? `This collection is already saved as “${result.collection.name}”.`
        : `Saved as “${result.collection.name}”. You can rename or delete it in Saved Collections.`,
    );
  }

  return (
    <div className="save-collection">
      {savedCollection ? (
        <>
          <Link
            to={`/collections/${encodeURIComponent(savedCollection.id)}`}
            className="button button--secondary"
          >
            <Icon name="bookmark" size={17} />
            View Saved Collection
          </Link>
          <span id="save-collection-note" className="save-collection__note">
            Saved in this browser only
          </span>
        </>
      ) : (
        <>
          <button
            type="button"
            className="button button--secondary"
            aria-describedby="save-collection-note"
            onClick={handleSave}
          >
            <Icon name="bookmark" size={17} />
            Save Collection
          </button>
          <span id="save-collection-note" className="save-collection__note">
            Saved in this browser only
          </span>
        </>
      )}
      {message && (
        <p className="save-collection__message" role="status">
          {message}
        </p>
      )}
      {savedCollection && (
        <Link to="/collections" className="text-link save-collection__all-link">
          Open Saved Collections
          <Icon name="arrow" size={15} />
        </Link>
      )}
    </div>
  );
}

function FilteredEmpty({ totalCount, onClear }) {
  return (
    <div className="collection-empty-filtered" role="status">
      <Illustration
        name="bunny-thinking"
        decorative
        className="collection-empty-filtered__illustration"
      />
      <h3>No demo deals match these filters.</h3>
      <p>
        None of the {formatCount(totalCount, "on-sale demo deal")} in this collection match the
        filters you chose. Widen a filter or clear them to see the full demo basket again.
      </p>
      <button type="button" className="button button--primary" onClick={onClear}>
        Clear Filters
        <Icon name="arrow" size={17} />
      </button>
    </div>
  );
}

function CollectionControls({ filters, onChange, onClear, retailers, categories, hasActiveFilters }) {
  return (
    <section className="collection-toolbar" aria-labelledby="collection-toolbar-heading">
      <div className="collection-toolbar__head">
        <div>
          <p className="eyebrow">Browse and compare</p>
          <h2 id="collection-toolbar-heading">Filter and sort demo deals</h2>
        </div>
        {hasActiveFilters && (
          <button type="button" className="button button--secondary button--small" onClick={onClear}>
            Clear Filters
          </button>
        )}
      </div>

      <div className="collection-controls">
        <label className="collection-control">
          <span>Retailer</span>
          <select
            value={filters.retailerId}
            onChange={(event) => onChange({ ...filters, retailerId: event.target.value })}
          >
            <option value="all">All retailers</option>
            {retailers.map((retailer) => (
              <option key={retailer.key} value={retailer.key}>
                {retailer.title}
              </option>
            ))}
          </select>
        </label>

        <label className="collection-control">
          <span>Grocery category</span>
          <select
            value={filters.categoryId}
            onChange={(event) => onChange({ ...filters, categoryId: event.target.value })}
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category.key} value={category.key}>
                {category.title}
              </option>
            ))}
          </select>
        </label>

        <label className="collection-control">
          <span>Price</span>
          <select
            value={filters.price}
            onChange={(event) => onChange({ ...filters, price: event.target.value })}
          >
            {PRICE_FILTER_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="collection-control">
          <span>Savings</span>
          <select
            value={filters.savings}
            onChange={(event) => onChange({ ...filters, savings: event.target.value })}
          >
            {SAVINGS_FILTER_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="collection-control">
          <span>Sort by</span>
          <select
            value={filters.sort}
            onChange={(event) => onChange({ ...filters, sort: event.target.value })}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="collection-control">
          <span>Group by</span>
          <select
            value={filters.group}
            onChange={(event) => onChange({ ...filters, group: event.target.value })}
          >
            {GROUP_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="collection-toolbar__note">
        <Icon name="leaf" size={14} />
        Savings filters and savings sorting use only deals with a reliable sample regular price.
        Deals without one stay visible unless you pick a savings filter.
      </p>
    </section>
  );
}

export default function DealCollectionPage() {
  const [collection] = useState(() => loadLatestDemoCollection());
  const [filters, setFilters] = useState(COLLECTION_FILTER_DEFAULTS);

  const items = collection?.items ?? [];
  const summary = useMemo(() => getCollectionSummary(items), [items]);
  const visibleDeals = useMemo(() => {
    const filtered = filterDealCollection(items, filters);
    const sorted = sortDealCollection(filtered, filters.sort);
    return groupDealCollection(sorted, filters.group);
  }, [items, filters]);
  const filteredCount = visibleDeals.reduce((total, group) => total + group.deals.length, 0);
  const rankById = useMemo(
    () => new Map(items.map((deal, index) => [deal.id, index + 1])),
    [items],
  );

  const hasActiveFilters =
    filters.retailerId !== COLLECTION_FILTER_DEFAULTS.retailerId ||
    filters.categoryId !== COLLECTION_FILTER_DEFAULTS.categoryId ||
    filters.price !== COLLECTION_FILTER_DEFAULTS.price ||
    filters.savings !== COLLECTION_FILTER_DEFAULTS.savings;

  function clearFilters() {
    setFilters((current) => ({
      ...current,
      retailerId: COLLECTION_FILTER_DEFAULTS.retailerId,
      categoryId: COLLECTION_FILTER_DEFAULTS.categoryId,
      price: COLLECTION_FILTER_DEFAULTS.price,
      savings: COLLECTION_FILTER_DEFAULTS.savings,
    }));
  }

  if (!collection) {
    return (
      <div className="deals-page">
        <section
          className="deal-result-card deal-result-card--empty"
          aria-labelledby="collection-empty-heading"
        >
          <Illustration
            name="bunny-searching"
            decorative
            className="deal-result-card__illustration"
            loading="eager"
          />
          <p className="eyebrow">My Deals</p>
          <h1 id="collection-empty-heading">No demo collection to show yet.</h1>
          <p className="deal-result-card__lede">
            Start on My Deals, review your preferences, and generate a sample collection. This
            page shows only the latest demo result from this browser tab.
          </p>
          <div className="deal-result-card__actions">
            <Link to="/deals" className="button button--primary">
              Go to My Deals
              <Icon name="arrow" size={17} />
            </Link>
            <Link to="/preferences" className="button button--secondary">
              Edit Preferences
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="deals-page">
      <header className="deals-head">
        <div className="deals-head__copy">
          <p className="eyebrow">My Deals · Demo collection</p>
          <h1>Your demo deal collection.</h1>
          <p className="deals-head__lede">
            These sample deals were ranked for the preferences you chose. Filter and sort them to
            browse your basket. They are local fixtures, not live retailer offers.
          </p>
        </div>
        <DemoNotice />
      </header>

      <CollectionSummary
        collection={collection}
        deals={items}
        unreliableCount={summary.unreliableRegularPriceCount}
      />

      {items.length > 0 ? (
        <>
          <CollectionControls
            filters={filters}
            onChange={setFilters}
            onClear={clearFilters}
            retailers={summary.retailers}
            categories={summary.categories}
            hasActiveFilters={hasActiveFilters}
          />

          <section className="collection-results" aria-labelledby="collection-results-heading">
            <div className="collection-results__head">
              <div>
                <p className="eyebrow">Gathered gently</p>
                <h2 id="collection-results-heading">Your sample deal collection</h2>
              </div>
              <span className="collection-results__note">Not a market-wide ranking</span>
            </div>

            <p className="collection-results__count" role="status">
              {hasActiveFilters
                ? `Showing ${formatCount(filteredCount, "demo deal")} of ${formatCount(
                    items.length,
                    "on-sale demo deal",
                  )}`
                : formatCount(items.length, "on-sale demo deal")}
            </p>

            {filteredCount === 0 ? (
              <FilteredEmpty totalCount={items.length} onClear={clearFilters} />
            ) : (
              visibleDeals.map((group) => (
                <section
                  key={group.key}
                  className="deal-group"
                  aria-labelledby={group.title ? `deal-group-${group.key}` : undefined}
                >
                  {group.title && (
                    <div className="deal-group__head">
                      <h3 id={`deal-group-${group.key}`}>{group.title}</h3>
                      <span>{formatCount(group.deals.length, "demo deal")}</span>
                    </div>
                  )}
                  <div className="deal-grid">
                    {group.deals.map((deal) => (
                      <DealCard key={deal.id} deal={deal} rank={rankById.get(deal.id)} />
                    ))}
                  </div>
                </section>
              ))
            )}
          </section>
        </>
      ) : (
        <section
          className="deal-result-card deal-result-card--empty"
          aria-labelledby="collection-no-items-heading"
        >
          <Illustration
            name="bunny-empty-basket"
            decorative
            className="deal-result-card__illustration"
          />
          <p className="eyebrow">Empty demo collection</p>
          <h2 id="collection-no-items-heading">This demo collection has no deals.</h2>
          <p className="deal-result-card__lede">
            The saved demo result did not include any on-sale sample items. Generate a new
            collection or adjust your preferences to try another mix.
          </p>
        </section>
      )}

      <div className="collection-actions">
        <Link to="/deals" className="button button--primary">
          Back to Deal Generation
          <Icon name="arrow" size={17} />
        </Link>
        <SaveCollectionAction collection={collection} />
        <Link to="/preferences" className="button button--secondary">
          Edit Preferences
        </Link>
      </div>

      <p className="collection-footnote">
        <Icon name="leaf" size={14} />
        Demo collection generated locally in this browser tab. Sample prices, savings, and
        conditions are illustrative and are not verified live offers.
      </p>
    </div>
  );
}
