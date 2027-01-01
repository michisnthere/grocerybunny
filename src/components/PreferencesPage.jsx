import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";
import {
  CATEGORY_OPTIONS,
  PRODUCT_SUGGESTIONS,
  RETAILER_OPTIONS,
  clonePreferences,
  getCategoryLabel,
  normalizePreferences,
} from "../preferences/preferencesData.js";
import { resetPreferences, savePreferences } from "../preferences/preferencesService.js";
import { usePreferences } from "../preferences/usePreferences.js";

const MAX_PRODUCT_INTERESTS = 24;
const MAX_INTEREST_LENGTH = 48;
const DEFAULT_IDEA_CATEGORY = "produce";

function interestKey(categoryId, label) {
  return `${categoryId}:${label.toLowerCase()}`;
}

function hasInterest(interests, categoryId, label) {
  const key = interestKey(categoryId, label);
  return interests.some((item) => interestKey(item.categoryId, item.label) === key);
}

export default function PreferencesPage() {
  const { preferences: savedPreferences, isLoading } = usePreferences();
  const initializedRef = useRef(false);
  const [draft, setDraft] = useState(null);
  const [ideaCategory, setIdeaCategory] = useState(DEFAULT_IDEA_CATEGORY);
  const [customInterest, setCustomInterest] = useState("");
  const [interestError, setInterestError] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (isLoading || initializedRef.current) return;

    initializedRef.current = true;
    setDraft(clonePreferences(savedPreferences));

    if (savedPreferences.selectedCategories.length > 0) {
      setIdeaCategory(savedPreferences.selectedCategories[0]);
    }
  }, [isLoading, savedPreferences]);

  if (isLoading || !draft) {
    return (
      <div className="preferences-page">
        <div className="preferences-loading" role="status">
          <Illustration
            name="bunny-arranging-groceries"
            decorative
            className="preferences-loading__mascot"
          />
          <p>Gathering your preferences…</p>
        </div>
      </div>
    );
  }

  const selectedRetailerCount = draft.selectedRetailers.length;
  const selectedCategoryCount = draft.selectedCategories.length;
  const interestCount = draft.productInterests.length;
  const hasAnyDraftChoice =
    selectedRetailerCount > 0 || selectedCategoryCount > 0 || interestCount > 0;
  const hasAnySavedChoice =
    savedPreferences.selectedRetailers.length > 0 ||
    savedPreferences.selectedCategories.length > 0 ||
    savedPreferences.productInterests.length > 0;
  const isDirty =
    JSON.stringify(normalizePreferences(draft)) !== JSON.stringify(savedPreferences);
  const suggestionCategory = CATEGORY_OPTIONS.some((item) => item.id === ideaCategory)
    ? ideaCategory
    : DEFAULT_IDEA_CATEGORY;
  const suggestions = PRODUCT_SUGGESTIONS[suggestionCategory] ?? [];
  const categoryLabel = getCategoryLabel(suggestionCategory);

  function updateDraft(updater) {
    setDraft((current) => (current ? updater(current) : current));
    setFeedback(null);
    setInterestError("");
    setShowResetConfirm(false);
  }

  function toggleRetailer(retailerId) {
    updateDraft((current) => {
      const isSelected = current.selectedRetailers.includes(retailerId);
      return {
        ...current,
        selectedRetailers: isSelected
          ? current.selectedRetailers.filter((id) => id !== retailerId)
          : [...current.selectedRetailers, retailerId],
      };
    });
  }

  function toggleCategory(categoryId) {
    updateDraft((current) => {
      const isSelected = current.selectedCategories.includes(categoryId);
      return {
        ...current,
        selectedCategories: isSelected
          ? current.selectedCategories.filter((id) => id !== categoryId)
          : [...current.selectedCategories, categoryId],
      };
    });
  }

  function addInterest(rawLabel, categoryId) {
    const label = rawLabel.trim().replace(/\s+/g, " ");

    if (!label) {
      setInterestError("Type a product interest first.");
      return false;
    }

    if (label.length > MAX_INTEREST_LENGTH) {
      setInterestError(`Keep product interests to ${MAX_INTEREST_LENGTH} characters or fewer.`);
      return false;
    }

    if (draft.productInterests.length >= MAX_PRODUCT_INTERESTS) {
      setInterestError(
        `You have added ${MAX_PRODUCT_INTERESTS} product interests. Remove one before adding another.`,
      );
      return false;
    }

    if (hasInterest(draft.productInterests, categoryId, label)) {
      setInterestError(`“${label}” is already added under ${getCategoryLabel(categoryId)}.`);
      return false;
    }

    updateDraft((current) => ({
      ...current,
      productInterests: [...current.productInterests, { label, categoryId }],
    }));
    setInterestError("");
    return true;
  }

  function removeInterest(categoryId, label) {
    updateDraft((current) => ({
      ...current,
      productInterests: current.productInterests.filter(
        (item) => interestKey(item.categoryId, item.label) !== interestKey(categoryId, label),
      ),
    }));
  }

  function handleCustomInterestSubmit(event) {
    event.preventDefault();
    const added = addInterest(customInterest, suggestionCategory);
    if (added) setCustomInterest("");
  }

  async function handleSave() {
    if (isSaving || !draft) return;

    setIsSaving(true);

    try {
      const normalized = await savePreferences(draft);
      setDraft(clonePreferences(normalized));
      setFeedback({
        type: "saved",
        message: "Your preferences are saved in this browser.",
      });
      setShowResetConfirm(false);
      setInterestError("");
    } catch {
      setFeedback({
        type: "error",
        message: "We could not save your preferences. Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReset() {
    if (isSaving) return;

    setIsSaving(true);

    try {
      const empty = await resetPreferences();
      setDraft(clonePreferences(empty));
      setCustomInterest("");
      setIdeaCategory(DEFAULT_IDEA_CATEGORY);
      setInterestError("");
      setShowResetConfirm(false);
      setFeedback({
        type: "reset",
        message: "Preferences reset. You can start fresh whenever you are ready.",
      });
    } catch {
      setFeedback({
        type: "error",
        message: "We could not reset your preferences. Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="preferences-page">
      <header className="preferences-head">
        <div className="preferences-head__copy">
          <p className="eyebrow">My Preferences</p>
          <h1>Shape your weekly basket.</h1>
          <p className="preferences-head__lede">
            Pick the stores you like to shop and the grocery categories that matter to your
            household. A few thoughtful choices help your demo deal collections feel more personal.
          </p>
        </div>
        <aside className="preferences-head__note" aria-label="A note about preferences">
          <span className="preferences-head__note-icon" aria-hidden="true">
            <Icon name="sprig" size={20} />
          </span>
          <p>
            <strong>Start with a few favorites.</strong>
            <span>You can change or reset these choices whenever you like.</span>
          </p>
        </aside>
      </header>

      <div className="preferences-layout">
        <div className="preferences-main">
          <section className="pref-panel" aria-labelledby="retailers-heading">
            <div className="pref-panel__head">
              <div>
                <span className="pref-step">Step one</span>
                <h2 id="retailers-heading">Where do you like to shop?</h2>
                <p>
                  These are planned retailer sources. Selecting one does not guarantee that
                  current deals or prices are available from that store.
                </p>
              </div>
              <span className="pref-count" aria-live="polite">
                {selectedRetailerCount} of {RETAILER_OPTIONS.length} selected
              </span>
            </div>

            <div className="retailer-choice-grid" role="group" aria-label="Retailer preferences">
              {RETAILER_OPTIONS.map((retailer) => {
                const isSelected = draft.selectedRetailers.includes(retailer.id);
                return (
                  <button
                    key={retailer.id}
                    type="button"
                    className={`retailer-choice retailer-choice--${retailer.tone}${isSelected ? " is-selected" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => toggleRetailer(retailer.id)}
                  >
                    <span className="retailer-choice__top">
                      <span className="retailer-choice__icon" aria-hidden="true">
                        <Icon name={retailer.icon} size={19} />
                      </span>
                      <span className="retailer-choice__check" aria-hidden="true">
                        <Icon name="check" size={13} />
                      </span>
                    </span>
                    <span className="retailer-choice__name">{retailer.name}</span>
                    <span className="retailer-choice__meta">Planned source</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pref-panel pref-panel--sage" aria-labelledby="categories-heading">
            <div className="pref-panel__head">
              <div>
                <span className="pref-step">Step two</span>
                <h2 id="categories-heading">What belongs in your basket?</h2>
                <p>
                  Choose as many grocery categories as you like. This helps focus demo deal
                  collections on the parts of the store that matter to you.
                </p>
              </div>
              <span className="pref-count" aria-live="polite">
                {selectedCategoryCount} of {CATEGORY_OPTIONS.length} selected
              </span>
            </div>

            <div className="category-choice-grid" role="group" aria-label="Grocery categories">
              {CATEGORY_OPTIONS.map((category) => {
                const isSelected = draft.selectedCategories.includes(category.id);
                return (
                  <button
                    key={category.id}
                    type="button"
                    className={`category-choice${isSelected ? " is-selected" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => toggleCategory(category.id)}
                  >
                    <span className="category-choice__top">
                      <span className="category-choice__icon" aria-hidden="true">
                        <Icon name={category.icon} size={18} />
                      </span>
                      <span className="category-choice__check" aria-hidden="true">
                        <Icon name="check" size={12} />
                      </span>
                    </span>
                    <span className="category-choice__label">{category.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pref-panel pref-panel--cream" aria-labelledby="products-heading">
            <div className="pref-panel__head">
              <div>
                <span className="pref-step">Step three</span>
                <h2 id="products-heading">Anything specific you look for?</h2>
                <p>
                  Add a few preferred brands, product types, or specific items. These notes
                  help shape demo matching, but they do not promise that every preference can
                  be matched or carried by a retailer.
                </p>
              </div>
              <span className="pref-count" aria-live="polite">
                {interestCount} {interestCount === 1 ? "interest" : "interests"}
              </span>
            </div>

            {interestCount === 0 ? (
              <div className="interest-empty">
                <span className="interest-empty__icon" aria-hidden="true">
                  <Icon name="tag" size={20} />
                </span>
                <div>
                  <p className="interest-empty__title">No product interests yet.</p>
                  <p>
                    Pick an idea below or add your own favorite brand, product type, or item.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="interest-list" aria-label="Selected product interests">
                {draft.productInterests.map((interest) => (
                  <li key={interestKey(interest.categoryId, interest.label)}>
                    <div className="interest-chip">
                      <span className="interest-chip__body">
                        <strong>{interest.label}</strong>
                        <small>{getCategoryLabel(interest.categoryId)}</small>
                      </span>
                      <button
                        type="button"
                        className="interest-chip__remove"
                        aria-label={`Remove ${interest.label}`}
                        onClick={() => removeInterest(interest.categoryId, interest.label)}
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="interest-ideas">
              <div className="interest-ideas__head">
                <label htmlFor="idea-category">Browse ideas for</label>
                <select
                  id="idea-category"
                  value={suggestionCategory}
                  onChange={(event) => {
                    setIdeaCategory(event.target.value);
                    setInterestError("");
                  }}
                >
                  {CATEGORY_OPTIONS.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="idea-chips">
                {suggestions.map((suggestion) => {
                  const added = hasInterest(draft.productInterests, suggestionCategory, suggestion);
                  return (
                    <button
                      key={suggestion}
                      type="button"
                      className={`idea-chip${added ? " is-added" : ""}`}
                      aria-pressed={added}
                      disabled={added}
                      onClick={() => addInterest(suggestion, suggestionCategory)}
                    >
                      <Icon name={added ? "check" : "plus"} size={14} />
                      {suggestion}
                    </button>
                  );
                })}
              </div>
            </div>

            <form className="interest-form" onSubmit={handleCustomInterestSubmit}>
              <label htmlFor="custom-interest">Add your own</label>
              <div className="interest-form__row">
                <input
                  id="custom-interest"
                  type="text"
                  value={customInterest}
                  maxLength={MAX_INTEREST_LENGTH}
                  placeholder={`e.g. ${suggestions[0] ?? "Your favorite item"}`}
                  onChange={(event) => {
                    setCustomInterest(event.target.value);
                    setInterestError("");
                  }}
                />
                <button type="submit" className="button button--secondary">
                  <Icon name="plus" size={16} />
                  Add
                </button>
              </div>
              <p className="interest-form__hint">
                Added under {categoryLabel}. You can enter a brand, product type, or specific
                item.
              </p>
              {interestError && (
                <p className="interest-form__error" role="alert">
                  {interestError}
                </p>
              )}
            </form>
          </section>
        </div>

        <aside className="preferences-summary" aria-labelledby="summary-heading">
          <span className="preferences-summary__sprig" aria-hidden="true">
            <Icon name="sprig" size={120} />
          </span>
          <div className="preferences-summary__head">
            <p className="preferences-summary__eyebrow">Your basket plan</p>
            <h2 id="summary-heading">Choices to carry forward.</h2>
          </div>

          <div className="preferences-summary__stats">
            <div className="preferences-summary__stat">
              <span>Retailers</span>
              <strong>
                {selectedRetailerCount}
                <small> / {RETAILER_OPTIONS.length}</small>
              </strong>
            </div>
            <div className="preferences-summary__stat">
              <span>Categories</span>
              <strong>
                {selectedCategoryCount}
                <small> / {CATEGORY_OPTIONS.length}</small>
              </strong>
            </div>
            <div className="preferences-summary__stat">
              <span>Product interests</span>
              <strong>{interestCount}</strong>
            </div>
          </div>

          <div className="preferences-summary__state" aria-live="polite">
            {isDirty ? (
              <span className="preferences-state preferences-state--dirty">
                <span className="preferences-state__dot" aria-hidden="true" />
                Unsaved changes
              </span>
            ) : (
              <span className="preferences-state">
                <Icon name={hasAnySavedChoice ? "check" : "leaf"} size={13} />
                {hasAnySavedChoice ? "All changes saved" : "Nothing saved yet"}
              </span>
            )}
          </div>

          <div className="preferences-summary__actions">
            <button
              type="button"
              className="button button--light preferences-summary__save"
              onClick={handleSave}
              disabled={isSaving}
            >
              <Icon name="check" size={17} />
              {isSaving ? "Saving…" : "Save Preferences"}
            </button>
            <button
              type="button"
              className="preferences-summary__reset"
              onClick={() => {
                setShowResetConfirm(true);
                setFeedback(null);
                setInterestError("");
              }}
              disabled={isSaving || (!hasAnyDraftChoice && !hasAnySavedChoice)}
            >
              Reset Preferences
            </button>
          </div>

          {showResetConfirm && (
            <div
              className="reset-confirm"
              role="alertdialog"
              aria-labelledby="reset-heading"
              aria-describedby="reset-description"
            >
              <p id="reset-heading" className="reset-confirm__title">
                Reset all preferences?
              </p>
              <p id="reset-description" className="reset-confirm__text">
                This clears every selected retailer, category, and product interest saved in
                this browser.
              </p>
              <div className="reset-confirm__actions">
                <button
                  type="button"
                  className="reset-confirm__danger"
                  onClick={handleReset}
                  disabled={isSaving}
                >
                  Yes, Reset
                </button>
                <button
                  type="button"
                  className="reset-confirm__keep"
                  autoFocus
                  onClick={() => setShowResetConfirm(false)}
                  disabled={isSaving}
                >
                  Keep My Choices
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`preferences-feedback${feedback.type === "error" ? " preferences-feedback--error" : ""}`}
              role={feedback.type === "error" ? "alert" : "status"}
            >
              <Icon name={feedback.type === "error" ? "leaf" : "check"} size={15} />
              <span>{feedback.message}</span>
            </div>
          )}

          <p className="preferences-summary__note">
            Saved in this browser only. Account sync is not connected yet.
          </p>
        </aside>
      </div>
    </div>
  );
}
