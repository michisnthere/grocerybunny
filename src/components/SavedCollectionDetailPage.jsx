import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  deleteSavedCollection,
  getSavedCollection,
  renameSavedCollection,
  subscribeSavedCollections,
} from "../collections/savedCollectionsService.js";
import { CATEGORY_OPTIONS, RETAILER_OPTIONS } from "../preferences/preferencesData.js";
import { getCollectionSummary } from "../deals/dealCollection.js";
import { formatCount, formatDate } from "../deals/dealFormatting.js";
import DealCard from "./DealCard.jsx";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";
import SavedStorageNotice from "./SavedStorageNotice.jsx";

const retailerById = new Map(RETAILER_OPTIONS.map((item) => [item.id, item]));
const categoryById = new Map(CATEGORY_OPTIONS.map((item) => [item.id, item]));

function SavedDemoNotice({ isDemo }) {
  if (!isDemo) return null;

  return (
    <aside className="demo-notice" aria-label="Saved demo data notice">
      <span className="demo-notice__icon" aria-hidden="true">
        <Icon name="tag" size={17} />
      </span>
      <div>
        <strong>Saved demo data — not live offers.</strong>
        <span>
          This snapshot keeps sample products and prices from when it was saved. It is not a
          current retailer offer.
        </span>
      </div>
    </aside>
  );
}

export default function SavedCollectionDetailPage() {
  const { collectionId } = useParams();
  const navigate = useNavigate();
  const [collection, setCollection] = useState(() => getSavedCollection(collectionId));
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(collection?.name ?? "");
  const [renameError, setRenameError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    setCollection(getSavedCollection(collectionId));
    setEditing(false);
    setRenameError("");
    setConfirmDelete(false);
    setStatusMessage("");
  }, [collectionId]);

  useEffect(
    () =>
      subscribeSavedCollections((nextCollections) => {
        setCollection(
          nextCollections.find((item) => item.id === collectionId) ?? null,
        );
      }),
    [collectionId],
  );

  if (!collection) {
    return (
      <div className="deals-page">
        <section
          className="deal-result-card deal-result-card--empty"
          aria-labelledby="saved-not-found-heading"
        >
          <Illustration
            name="bunny-empty-basket"
            decorative
            className="deal-result-card__illustration"
            loading="eager"
          />
          <p className="eyebrow">Saved Collections</p>
          <h1 id="saved-not-found-heading">This saved collection was not found.</h1>
          <p className="deal-result-card__lede">
            It may have been deleted, or it was saved in a different browser. Saved collections
            stay in the browser where you saved them.
          </p>
          <div className="deal-result-card__actions">
            <Link to="/collections" className="button button--primary">
              Back to Saved Collections
              <Icon name="arrow" size={17} />
            </Link>
            <Link to="/deals" className="button button--secondary">
              Generate My Deals
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const items = collection.items;
  const summary = getCollectionSummary(items);
  const savedDate = formatDate(collection.savedAt) ?? "Date unknown";
  const { preferences } = collection;
  const prefRetailers = (preferences?.selectedRetailers ?? [])
    .map((id) => retailerById.get(id)?.name)
    .filter(Boolean);
  const prefCategories = (preferences?.selectedCategories ?? [])
    .map((id) => categoryById.get(id)?.label)
    .filter(Boolean);
  const prefInterests = (preferences?.productInterests ?? []).map((interest) => interest.label);

  function startRename() {
    setEditing(true);
    setDraftName(collection.name);
    setRenameError("");
    setConfirmDelete(false);
    setStatusMessage("");
  }

  function cancelRename() {
    setEditing(false);
    setDraftName(collection.name);
    setRenameError("");
  }

  function submitRename(event) {
    event.preventDefault();
    const result = renameSavedCollection(collection.id, draftName);

    if (!result.ok) {
      if (result.reason === "not-found") {
        navigate("/collections", { replace: true });
        return;
      }
      setRenameError("Enter a name for this collection.");
      return;
    }

    setCollection(result.collection);
    setEditing(false);
    setDraftName(result.collection.name);
    setRenameError("");
    setStatusMessage(`Renamed to “${result.collection.name}”.`);
  }

  function handleDelete() {
    const result = deleteSavedCollection(collection.id);
    navigate("/collections", {
      replace: true,
      state: {
        statusMessage: result.deleted
          ? `Deleted “${collection.name}”.`
          : "This collection was already removed.",
      },
    });
  }

  return (
    <div className="deals-page saved-detail-page">
      <header className="deals-head">
        <div className="deals-head__copy">
          <p className="eyebrow">Saved Collections · Saved snapshot</p>
          {editing ? (
            <form className="saved-detail__rename" onSubmit={submitRename}>
              <label htmlFor="saved-detail-rename">Collection name</label>
              <input
                id="saved-detail-rename"
                type="text"
                value={draftName}
                maxLength={80}
                autoFocus
                aria-invalid={renameError ? "true" : undefined}
                aria-describedby={renameError ? "saved-detail-rename-error" : undefined}
                onChange={(event) => {
                  setDraftName(event.target.value);
                  if (renameError) setRenameError("");
                }}
              />
              {renameError && (
                <p id="saved-detail-rename-error" className="saved-form-error" role="alert">
                  {renameError}
                </p>
              )}
              <div className="saved-detail__rename-actions">
                <button type="submit" className="button button--primary button--small">
                  Save Name
                </button>
                <button
                  type="button"
                  className="button button--secondary button--small"
                  onClick={cancelRename}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <h1>{collection.name}</h1>
          )}
          <p className="deals-head__lede">
            Saved on {savedDate} with {formatCount(items.length, "deal")}. This is the notebook
            page exactly as you kept it.
          </p>
        </div>
        <SavedDemoNotice isDemo={collection.isDemo} />
      </header>

      <SavedStorageNotice />

      {statusMessage && (
        <p className="saved-status" role="status">
          <Icon name="check" size={15} />
          {statusMessage}
        </p>
      )}

      <div className="saved-detail__actions">
        <Link to="/collections" className="button button--secondary">
          Back to Saved Collections
        </Link>
        <button type="button" className="button button--secondary" onClick={startRename}>
          Rename
        </button>
        <button
          type="button"
          className="button button--secondary"
          onClick={() => {
            setConfirmDelete(true);
            setEditing(false);
            setStatusMessage("");
          }}
        >
          Delete Collection
        </button>
      </div>

      {confirmDelete && (
        <section
          className="saved-detail__confirm"
          role="group"
          aria-label={`Confirm deletion of ${collection.name}`}
        >
          <p>
            <strong>Delete “{collection.name}”?</strong>
          </p>
          <p>This removes the saved snapshot from this browser. It cannot be undone.</p>
          <div className="saved-confirm__actions">
            <button
              type="button"
              className="button button--danger"
              onClick={handleDelete}
            >
              Delete Collection
            </button>
            <button
              type="button"
              className="button button--secondary"
              autoFocus
              onClick={() => setConfirmDelete(false)}
            >
              Keep It
            </button>
          </div>
        </section>
      )}

      <section className="collection-summary" aria-labelledby="saved-summary-heading">
        <div className="collection-summary__head">
          <div>
            <p className="eyebrow">Snapshot summary</p>
            <h2 id="saved-summary-heading">
              {formatCount(summary.totalCount, "saved demo deal")} kept in this collection.
            </h2>
          </div>
          <span className="status-badge">
            <Icon name="calendar" size={14} />
            Saved {savedDate}
          </span>
        </div>

        <div className="collection-stat-row">
          <div className="collection-stat">
            <strong>{summary.totalCount}</strong>
            <span>deals</span>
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
            <span className="collection-summary__label">Retailers in this snapshot</span>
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
            <span className="collection-summary__label">Categories in this snapshot</span>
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
            <strong>Preferences when saved:</strong>{" "}
            {[prefRetailers.join(", "), prefCategories.join(", "), prefInterests.join(", ")]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        {summary.unreliableRegularPriceCount > 0 && (
          <p className="collection-summary__incomplete">
            <Icon name="leaf" size={14} />
            <span>
              {formatCount(summary.unreliableRegularPriceCount, "deal")} in this snapshot{" "}
              {summary.unreliableRegularPriceCount === 1 ? "has" : "have"} no reliable regular
              price. {summary.unreliableRegularPriceCount === 1 ? "It shows" : "They show"} no
              regular price and no savings comparison.
            </span>
          </p>
        )}
      </section>

      <p className="saved-snapshot-note">
        <Icon name="bookmark" size={15} />
        This page uses only the snapshot saved on {savedDate}. Later changes to the demo catalog
        or future retailer data do not change these prices, conditions, or product details.
      </p>

      <section className="collection-results" aria-labelledby="saved-deals-heading">
        <div className="collection-results__head">
          <div>
            <p className="eyebrow">Kept in this notebook</p>
            <h2 id="saved-deals-heading">Deals in this saved collection</h2>
          </div>
          <span className="collection-results__note">Original saved snapshot</span>
        </div>

        <div className="deal-grid">
          {items.map((deal, index) => (
            <DealCard key={deal.id} deal={deal} rank={index + 1} />
          ))}
        </div>
      </section>

      <div className="collection-actions">
        <Link to="/deals" className="button button--primary">
          Generate New Deals
          <Icon name="arrow" size={17} />
        </Link>
        <Link to="/collections" className="button button--secondary">
          Back to Saved Collections
        </Link>
      </div>

      <p className="collection-footnote">
        <Icon name="leaf" size={14} />
        Saved in this browser only. This prototype storage is not synced to an account or other
        devices, and saved demo deals are not verified live offers.
      </p>
    </div>
  );
}
