import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CATEGORY_OPTIONS,
  RETAILER_OPTIONS,
  getCategoryLabel,
} from "../preferences/preferencesData.js";
import { usePreferences } from "../preferences/usePreferences.js";
import {
  GENERATION_STEPS,
  SIMULATED_FAILURE_CODE,
  generateDealCollection,
  getGenerationReadiness,
} from "../deals/dealGenerationService.js";
import {
  clearLatestDemoCollection,
  saveLatestDemoCollection,
} from "../deals/demoCollectionStore.js";
import { formatCount, formatCurrency } from "../deals/dealFormatting.js";
import BotanicalSprig from "./BotanicalSprig.jsx";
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
          This prototype uses local sample products. It does not contact retailer systems or
          check current prices.
        </span>
      </div>
    </aside>
  );
}

function PreferencesSummary({ preferences }) {
  return (
    <div className="deals-pref-summary">
      <div className="deals-pref-group">
        <div className="deals-pref-group__head">
          <span className="deals-pref-group__label">Retailers</span>
          <span className="deals-pref-group__count">
            {formatCount(preferences.selectedRetailers.length, "retailer")} selected
          </span>
        </div>
        <ul className="deal-chip-list">
          {preferences.selectedRetailers.map((id) => {
            const retailer = retailerById.get(id);
            if (!retailer) return null;

            return (
              <li key={id} className={`deal-chip deal-chip--${retailer.tone}`}>
                <span className="deal-chip__icon" aria-hidden="true">
                  <Icon name={retailer.icon} size={15} />
                </span>
                {retailer.name}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="deals-pref-group">
        <div className="deals-pref-group__head">
          <span className="deals-pref-group__label">Grocery categories</span>
          <span className="deals-pref-group__count">
            {formatCount(preferences.selectedCategories.length, "category", "categories")} selected
          </span>
        </div>
        <ul className="deal-chip-list">
          {preferences.selectedCategories.map((id) => {
            const category = categoryById.get(id);
            if (!category) return null;

            return (
              <li key={id} className="deal-chip deal-chip--category">
                <span className="deal-chip__icon" aria-hidden="true">
                  <Icon name={category.icon} size={15} />
                </span>
                {category.label}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="deals-pref-group">
        <div className="deals-pref-group__head">
          <span className="deals-pref-group__label">Product interests</span>
          <span className="deals-pref-group__count">
            {preferences.productInterests.length === 0
              ? "Optional"
              : `${formatCount(preferences.productInterests.length, "interest")} saved`}
          </span>
        </div>
        {preferences.productInterests.length > 0 ? (
          <ul className="deal-interest-list">
            {preferences.productInterests.map((interest) => (
              <li key={`${interest.categoryId}-${interest.label.toLowerCase()}`}>
                <span>{interest.label}</span>
                <small>{getCategoryLabel(interest.categoryId)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="deals-review__empty">
            No specific product interests saved. Demo ranking will focus on your selected
            retailers and categories.
          </p>
        )}
      </div>
    </div>
  );
}

function MissingPreferences({ readiness }) {
  return (
    <div className="deals-page">
      <section className="deals-missing" aria-labelledby="deals-missing-heading">
        <Illustration
          name="bunny-shopping-cart"
          decorative
          className="deals-missing__illustration"
          loading="eager"
        />
        <p className="eyebrow">My Deals</p>
        <h1 id="deals-missing-heading">Let&apos;s choose a few favorites first.</h1>
        <p className="deals-missing__lede">
          To gather demo deals, add at least one retailer and one grocery category to your
          preferences. Nothing is generated until you choose them and start the flow.
        </p>

        <ul className="deals-missing__checklist">
          <li className={readiness.hasRetailers ? "is-ready" : "is-missing"}>
            <span className="deals-missing__check" aria-hidden="true">
              <Icon name={readiness.hasRetailers ? "check" : "plus"} size={15} />
            </span>
            <span>
              <strong>Retailers</strong>
              <small>
                {readiness.hasRetailers
                  ? `${formatCount(readiness.preferences.selectedRetailers.length, "retailer")} selected`
                  : "Choose at least one retailer"}
              </small>
            </span>
          </li>
          <li className={readiness.hasCategories ? "is-ready" : "is-missing"}>
            <span className="deals-missing__check" aria-hidden="true">
              <Icon name={readiness.hasCategories ? "check" : "plus"} size={15} />
            </span>
            <span>
              <strong>Grocery categories</strong>
              <small>
                {readiness.hasCategories
                  ? `${formatCount(readiness.preferences.selectedCategories.length, "category", "categories")} selected`
                  : "Choose at least one grocery category"}
              </small>
            </span>
          </li>
        </ul>

        <div className="deals-missing__actions">
          <Link to="/preferences" className="button button--primary">
            Open My Preferences
            <Icon name="arrow" size={17} />
          </Link>
          <Link to="/" className="button button--secondary">
            Back to Dashboard
          </Link>
        </div>

        <p className="deals-missing__note">
          <Icon name="leaf" size={14} />
          After that, My Deals uses local demo data only. It does not contact retailers or check
          live offers.
        </p>
      </section>
    </div>
  );
}

function GenerationProgress({ progress, preferences }) {
  const activeIndex = progress?.index ?? 0;

  return (
    <div className="deals-page">
      <section
        className="deal-progress-card"
        role="status"
        aria-live="polite"
        aria-labelledby="deal-progress-heading"
      >
        <Illustration
          name="bunny-searching"
          decorative
          className="deal-progress-card__illustration"
          loading="eager"
        />
        <p className="eyebrow">Gathering demo deals</p>
        <h1 id="deal-progress-heading">Gathering a little basket of sample deals…</h1>
        <p className="deal-progress-card__detail">
          {progress?.detail ?? "Preparing your local demo collection."}
        </p>

        <div
          className="deal-progress-bar"
          role="progressbar"
          aria-label="Demo generation progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress?.progress ?? 0}
        >
          <span style={{ width: `${progress?.progress ?? 0}%` }} />
        </div>
        <div className="deal-progress-card__status">
          <span>{progress?.label ?? "Preparing"}</span>
          <strong>{progress?.progress ?? 0}%</strong>
        </div>

        <ol className="deal-progress-steps">
          {GENERATION_STEPS.map((step, index) => {
            const state =
              index < activeIndex ? "done" : index === activeIndex ? "active" : "upcoming";
            return (
              <li key={step.id} className={`deal-progress-step is-${state}`}>
                <span className="deal-progress-step__mark" aria-hidden="true">
                  {state === "done" ? <Icon name="check" size={13} /> : index + 1}
                </span>
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>

        <div className="deal-progress-card__preferences">
          <span>
            {formatCount(preferences.selectedRetailers.length, "retailer")} ·{" "}
            {formatCount(preferences.selectedCategories.length, "category", "categories")}
          </span>
        </div>

        <p className="deal-progress-card__note">
          <Icon name="leaf" size={14} />
          Local demo only. No retailer systems are queried and no fake network requests are made.
        </p>
      </section>
    </div>
  );
}

function GenerationError({ message, onRetry, onBack }) {
  return (
    <div className="deals-page">
      <section className="deal-result-card deal-result-card--error" role="alert" aria-labelledby="deal-error-heading">
        <Illustration
          name="bunny-resting"
          decorative
          className="deal-result-card__illustration"
          loading="eager"
        />
        <p className="eyebrow">Demo generation paused</p>
        <h1 id="deal-error-heading">The demo basket tipped over for a moment.</h1>
        <p className="deal-result-card__lede">
          {message === SIMULATED_FAILURE_CODE
            ? "This was a simulated failure in the prototype. No retailer systems were contacted, and your preferences are safe."
            : "The local demo could not finish. No retailer systems were contacted, and your preferences are safe."}
        </p>

        <div className="deal-result-card__actions">
          <button type="button" className="button button--primary" onClick={onRetry}>
            Try Again
            <Icon name="arrow" size={17} />
          </button>
          <button type="button" className="button button--secondary" onClick={onBack}>
            Back to Review
          </button>
        </div>

        <p className="deal-result-card__note">
          <Icon name="leaf" size={14} />
          Try Again runs the normal demo flow. Use the prototype outcome control if you want to
          preview a failure again.
        </p>
      </section>
    </div>
  );
}

function EmptyResult({ onBack }) {
  return (
    <div className="deals-page">
      <section className="deal-result-card deal-result-card--empty" role="status" aria-labelledby="deal-empty-heading">
        <Illustration
          name="bunny-empty-basket"
          decorative
          className="deal-result-card__illustration"
          loading="eager"
        />
        <p className="eyebrow">No demo matches</p>
        <h1 id="deal-empty-heading">Nothing on sale in this demo mix.</h1>
        <p className="deal-result-card__lede">
          None of the local sample offers are currently on sale for this retailer and category
          combination. This is demo data, not live availability. Try a broader mix or preview the
          normal demo outcome.
        </p>

        <div className="deal-result-card__actions">
          <button type="button" className="button button--primary" onClick={onBack}>
            Back to Review
            <Icon name="arrow" size={17} />
          </button>
          <Link to="/preferences" className="button button--secondary">
            Adjust Preferences
          </Link>
        </div>

        <p className="deal-result-card__note">
          <Icon name="leaf" size={14} />
          No fake results are shown when the demo has no matching on-sale sample items.
        </p>
      </section>
    </div>
  );
}

function SuccessResult({ collection, onGenerateAgain }) {
  const topDeals = collection.items.slice(0, 3);
  const retailerCount = collection.preferences.selectedRetailers.length;
  const categoryCount = collection.preferences.selectedCategories.length;

  return (
    <div className="deals-page">
      <section className="deal-result-card deal-result-card--success" role="status" aria-labelledby="deals-success-heading">
        <Illustration
          name="bunny-celebrating"
          decorative
          className="deal-result-card__illustration"
          loading="eager"
        />
        <p className="eyebrow">Demo collection ready</p>
        <h1 id="deals-success-heading">Your sample deals are gathered.</h1>
        <p className="deal-result-card__lede">
          {formatCount(collection.items.length, "on-sale demo deal")} matched your selected
          retailers and categories. Everything here is sample data, not verified live offers.
        </p>

        <div className="deal-result-stats">
          <div>
            <strong>{retailerCount}</strong>
            <span>{retailerCount === 1 ? "retailer" : "retailers"}</span>
          </div>
          <div>
            <strong>{categoryCount}</strong>
            <span>{categoryCount === 1 ? "category" : "categories"}</span>
          </div>
          <div>
            <strong>{collection.items.length}</strong>
            <span>demo deals</span>
          </div>
        </div>

        {topDeals.length > 0 && (
          <div className="deal-success-preview">
            <p className="deal-success-preview__label">A peek at your top demo matches</p>
            <ul>
              {topDeals.map((deal, index) => {
                const retailer = retailerById.get(deal.retailerId);
                return (
                  <li key={deal.id}>
                    <span className="deal-success-preview__rank">{index + 1}</span>
                    <span className="deal-success-preview__name">
                      <strong>{deal.name}</strong>
                      <small>
                        {retailer?.name ?? "Demo store"} · {getCategoryLabel(deal.categoryId)}
                      </small>
                    </span>
                    <span className="deal-success-preview__price">
                      {formatCurrency(deal.salePrice)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="deal-result-card__actions">
          <Link to="/deals/collection" className="button button--primary">
            View My Demo Deals
            <Icon name="arrow" size={17} />
          </Link>
          <button type="button" className="button button--secondary" onClick={onGenerateAgain}>
            Generate Again
          </button>
        </div>

        <p className="deal-result-card__note">
          <Icon name="leaf" size={14} />
          Ranked by preference relevance first, then sample savings and price. This demo ranking is
          not a market-wide comparison.
        </p>
      </section>
    </div>
  );
}

export default function DealsPage() {
  const { preferences, isLoading } = usePreferences();
  const readiness = getGenerationReadiness(preferences);
  const [stage, setStage] = useState("review");
  const [scenario, setScenario] = useState("normal");
  const [progress, setProgress] = useState(null);
  const [collection, setCollection] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const abortRef = useRef(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (isLoading || readiness.isReady) return;
    abortRef.current?.abort();
    abortRef.current = null;
    setStage("review");
    setProgress(null);
    setCollection(null);
    setErrorMessage("");
  }, [isLoading, readiness.isReady]);

  async function runGeneration(requestedScenario = scenario) {
    if (!readiness.isReady || abortRef.current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    clearLatestDemoCollection();
    setCollection(null);
    setErrorMessage("");
    setStage("generating");
    setProgress({
      ...GENERATION_STEPS[0],
      index: 0,
      totalSteps: GENERATION_STEPS.length,
    });

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    try {
      const result = await generateDealCollection({
        preferences,
        scenario: requestedScenario,
        signal: controller.signal,
        stepDelayMs: prefersReducedMotion ? 120 : 380,
        onProgress: (update) => {
          if (!controller.signal.aborted) setProgress(update);
        },
      });

      if (controller.signal.aborted) return;

      setCollection(result);
      if (result.items.length > 0) {
        saveLatestDemoCollection(result);
        setStage("success");
      } else {
        setStage("empty");
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
      setErrorMessage(error?.code === SIMULATED_FAILURE_CODE ? SIMULATED_FAILURE_CODE : "UNKNOWN");
      setStage("error");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  function returnToReview() {
    setStage("review");
    setProgress(null);
    setCollection(null);
    setErrorMessage("");
  }

  function handleGenerateAgain() {
    clearLatestDemoCollection();
    returnToReview();
  }

  function handleTryAgain() {
    setScenario("normal");
    runGeneration("normal");
  }

  if (isLoading) {
    return (
      <div className="deals-page">
        <div className="deals-loading" role="status">
          <span className="deals-loading__icon" aria-hidden="true">
            <Icon name="sprig" size={22} />
          </span>
          <p>Reading your saved preferences…</p>
        </div>
      </div>
    );
  }

  if (!readiness.isReady) {
    return <MissingPreferences readiness={readiness} />;
  }

  if (stage === "generating") {
    return <GenerationProgress progress={progress} preferences={readiness.preferences} />;
  }

  if (stage === "error") {
    return (
      <GenerationError
        message={errorMessage}
        onRetry={handleTryAgain}
        onBack={returnToReview}
      />
    );
  }

  if (stage === "empty") {
    return <EmptyResult onBack={returnToReview} />;
  }

  if (stage === "success" && collection) {
    return <SuccessResult collection={collection} onGenerateAgain={handleGenerateAgain} />;
  }

  return (
    <div className="deals-page">
      <header className="deals-head">
        <div className="deals-head__copy">
          <p className="eyebrow">My Deals</p>
          <h1>Let&apos;s gather your demo deals.</h1>
          <p className="deals-head__lede">
            Review the preferences you saved, then start a local demo generation. Grocery Bunny
            will gather only on-sale sample items and rank them around your choices.
          </p>
        </div>
        <DemoNotice />
      </header>

      <div className="deals-layout">
        <section className="deals-review" aria-labelledby="deals-review-heading">
          <div className="deals-review__head">
            <div>
              <span className="pref-step">Step one</span>
              <h2 id="deals-review-heading">Your saved preferences</h2>
              <p>These are the choices used for this demo collection.</p>
            </div>
            <Link to="/preferences" className="text-link">
              Edit Preferences
              <Icon name="arrow" size={15} />
            </Link>
          </div>

          <PreferencesSummary preferences={readiness.preferences} />

          <p className="deals-review__footnote">
            <Icon name="leaf" size={14} />
            Retailer sources are planned. Demo deals use the local sample table and do not
            guarantee current store availability.
          </p>
        </section>

        <section className="deal-generate-panel" aria-labelledby="deal-generate-heading">
          <BotanicalSprig className="deal-generate-panel__sprig" />
          <p className="deal-generate-panel__eyebrow">Your next step</p>
          <h2 id="deal-generate-heading">Generate My Deals</h2>
          <p className="deal-generate-panel__text">
            Grocery Bunny will keep only on-sale sample items from your selected retailers and
            categories. Preference relevance carries the most weight, followed by sample savings
            and price.
          </p>

          <ul className="deal-generate-panel__points">
            <li>
              <Icon name="check" size={15} />
              Only on-sale demo items are included
            </li>
            <li>
              <Icon name="check" size={15} />
              Regular-priced samples are left out
            </li>
            <li>
              <Icon name="check" size={15} />
              Promotion conditions are shown when present
            </li>
          </ul>

          <div className="deal-scenario">
            <label htmlFor="demo-scenario">Prototype outcome</label>
            <select
              id="demo-scenario"
              value={scenario}
              onChange={(event) => setScenario(event.target.value)}
            >
              <option value="normal">Normal demo results</option>
              <option value="empty">No matching demo deals</option>
              <option value="failure">Simulated failure</option>
            </select>
            <p>
              Use this to preview how the prototype handles empty results or a temporary failure.
              Normal is the default demo.
            </p>
          </div>

          <button
            type="button"
            className="button button--light deal-generate-panel__button"
            onClick={() => runGeneration(scenario)}
          >
            <Icon name="tag" size={18} />
            Generate My Deals
          </button>
          <p className="deal-generate-panel__note">
            No fake network requests. Progress is simulated locally for this prototype.
          </p>
        </section>
      </div>
    </div>
  );
}
