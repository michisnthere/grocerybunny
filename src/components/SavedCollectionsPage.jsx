import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  deleteSavedCollection,
  renameSavedCollection,
} from "../collections/savedCollectionsService.js";
import { useSavedCollections } from "../collections/useSavedCollections.js";
import { getCollectionSummary } from "../deals/dealCollection.js";
import { formatCount, formatDate } from "../deals/dealFormatting.js";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";
import SavedStorageNotice from "./SavedStorageNotice.jsx";

function formatSavedDate(value) {
  return formatDate(value) ?? "Date unknown";
}

export default function SavedCollectionsPage() {
  const location = useLocation();
  const [collections, setCollections] = useSavedCollections();
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState("");
  const [renameError, setRenameError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [statusMessage, setStatusMessage] = useState(
    () => location.state?.statusMessage ?? "",
  );

  function startRename(collection) {
    setEditingId(collection.id);
    setDraftName(collection.name);
    setRenameError("");
    setConfirmDeleteId(null);
    setStatusMessage("");
  }

  function cancelRename() {
    setEditingId(null);
    setDraftName("");
    setRenameError("");
  }

  function submitRename(event, collectionId) {
    event.preventDefault();
    const result = renameSavedCollection(collectionId, draftName);

    if (!result.ok) {
      setRenameError(
        result.reason === "not-found"
          ? "This collection is no longer saved."
          : "Enter a name for this collection.",
      );
      if (result.reason === "not-found") setCollections(result.collections);
      return;
    }

    setCollections(result.collections);
    setEditingId(null);
    setDraftName("");
    setRenameError("");
    setStatusMessage(`Renamed to “${result.collection.name}”.`);
  }

  function confirmDelete(collection) {
    const result = deleteSavedCollection(collection.id);
    setCollections(result.collections);
    setConfirmDeleteId(null);
    setEditingId(null);
    setStatusMessage(
      result.deleted ? `Deleted “${collection.name}”.` : "This collection was already removed.",
    );
  }

  const hasCollections = collections.length > 0;

  return (
    <div className="saved-collections-page">
      <header className="saved-head">
        <div className="saved-head__copy">
          <p className="eyebrow">Saved Collections</p>
          <h1>Your saved finds, kept close.</h1>
          <p className="saved-head__lede">
            Each saved collection is a quiet little notebook of the demo deals you chose to keep,
            with the prices and conditions from the moment you saved it.
          </p>
        </div>
        <SavedStorageNotice />
      </header>

      {statusMessage && (
        <p className="saved-status" role="status">
          <Icon name="check" size={15} />
          {statusMessage}
        </p>
      )}

      {!hasCollections ? (
        <section className="saved-empty" aria-labelledby="saved-empty-heading">
          <div className="saved-empty__art" aria-hidden="true">
            <Illustration
              name="bunny-organizing-collections"
              decorative
              className="saved-empty__illustration"
            />
          </div>
          <p className="eyebrow">Nothing saved yet</p>
          <h2 id="saved-empty-heading">Your notebook is waiting for its first collection.</h2>
          <p className="saved-empty__text">
            Generate demo deals, then press Save Collection on the result. Your saved snapshot
            will wait for you here, even after the demo catalog changes.
          </p>
          <div className="saved-empty__actions">
            <Link to="/deals" className="button button--primary">
              Generate My Deals
              <Icon name="arrow" size={17} />
            </Link>
            <Link to="/preferences" className="button button--secondary">
              Edit Preferences
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="saved-list-head">
            <p className="saved-list-count">
              <Icon name="bookmark" size={15} />
              {formatCount(collections.length, "saved collection")} in this browser
            </p>
            <Link to="/deals" className="text-link">
              Generate More Deals
              <Icon name="arrow" size={15} />
            </Link>
          </div>

          <ul className="saved-grid">
            {collections.map((collection) => {
              const summary = getCollectionSummary(collection.items);
              const isEditing = editingId === collection.id;
              const isConfirmingDelete = confirmDeleteId === collection.id;
              const previewNames = collection.items.slice(0, 3).map((deal) => deal.name);
              const extraCount = collection.items.length - previewNames.length;
              const savedDate = formatSavedDate(collection.savedAt);
              const collectionHref = `/collections/${encodeURIComponent(collection.id)}`;

              return (
                <li key={collection.id}>
                  <article className="saved-card" aria-labelledby={`saved-card-title-${collection.id}`}>
                    <div className="saved-card__top">
                      <span className="saved-card__stamp">
                        <Icon name="calendar" size={14} />
                        Saved {savedDate}
                      </span>
                      <span className="saved-card__count">
                        {formatCount(collection.items.length, "deal")}
                      </span>
                    </div>

                    {isEditing ? (
                      <form
                        className="saved-rename-form"
                        onSubmit={(event) => submitRename(event, collection.id)}
                      >
                        <label htmlFor={`rename-${collection.id}`}>Collection name</label>
                        <input
                          id={`rename-${collection.id}`}
                          type="text"
                          value={draftName}
                          maxLength={80}
                          autoFocus
                          aria-invalid={renameError ? "true" : undefined}
                          aria-describedby={
                            renameError ? `rename-error-${collection.id}` : undefined
                          }
                          onChange={(event) => {
                            setDraftName(event.target.value);
                            if (renameError) setRenameError("");
                          }}
                        />
                        {renameError && (
                          <p
                            id={`rename-error-${collection.id}`}
                            className="saved-form-error"
                            role="alert"
                          >
                            {renameError}
                          </p>
                        )}
                        <div className="saved-rename-form__actions">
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
                      <h2 id={`saved-card-title-${collection.id}`}>{collection.name}</h2>
                    )}

                    <p className="saved-card__meta">
                      Saved on {savedDate} · {formatCount(collection.items.length, "deal")}
                    </p>

                    <div className="saved-card__chips">
                      <ul className="deal-chip-list" aria-label="Retailers in this collection">
                        {summary.retailers.map((retailer) => (
                          <li
                            key={retailer.key}
                            className={`deal-chip deal-chip--${retailer.tone}`}
                          >
                            <span className="deal-chip__icon" aria-hidden="true">
                              <Icon name={retailer.icon} size={14} />
                            </span>
                            {retailer.title}
                            <span className="deal-chip__count">{retailer.count}</span>
                          </li>
                        ))}
                      </ul>
                      <ul className="deal-chip-list" aria-label="Categories in this collection">
                        {summary.categories.map((category) => (
                          <li key={category.key} className="deal-chip deal-chip--category">
                            <span className="deal-chip__icon" aria-hidden="true">
                              <Icon name={category.icon} size={14} />
                            </span>
                            {category.title}
                            <span className="deal-chip__count">{category.count}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {previewNames.length > 0 && (
                      <div className="saved-card__preview">
                        <span className="saved-card__preview-label">Inside this notebook</span>
                        <p>
                          {previewNames.join(", ")}
                          {extraCount > 0 ? ` and ${formatCount(extraCount, "more deal")}` : ""}
                        </p>
                      </div>
                    )}

                    {isConfirmingDelete ? (
                      <div
                        className="saved-card__confirm"
                        role="group"
                        aria-label={`Confirm deletion of ${collection.name}`}
                      >
                        <p>
                          <strong>Delete “{collection.name}”?</strong>
                        </p>
                        <p>
                          This removes the saved snapshot from this browser. It cannot be undone.
                        </p>
                        <div className="saved-confirm__actions">
                          <button
                            type="button"
                            className="button button--danger button--small"
                            onClick={() => confirmDelete(collection)}
                          >
                            Delete Collection
                          </button>
                          <button
                            type="button"
                            className="button button--secondary button--small"
                            autoFocus
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Keep It
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="saved-card__actions">
                        <Link to={collectionHref} className="button button--primary button--small">
                          Open Collection
                          <Icon name="arrow" size={15} />
                        </Link>
                        <button
                          type="button"
                          className="button button--secondary button--small"
                          onClick={() => startRename(collection)}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="button button--secondary button--small"
                          onClick={() => {
                            setConfirmDeleteId(collection.id);
                            setEditingId(null);
                            setStatusMessage("");
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
