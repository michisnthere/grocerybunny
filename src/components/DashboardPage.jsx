import { Link } from "react-router-dom";
import { RETAILER_OPTIONS } from "../preferences/preferencesData.js";
import { usePreferences } from "../preferences/usePreferences.js";
import { useSavedCollections } from "../collections/useSavedCollections.js";
import { formatCount, formatDate } from "../deals/dealFormatting.js";
import BotanicalSprig from "./BotanicalSprig.jsx";
import BunnyMascot from "./BunnyMascot.jsx";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";

export default function DashboardPage() {
  const { preferences, isLoading } = usePreferences();
  const [savedCollections] = useSavedCollections();
  const recentCollections = savedCollections.slice(0, 3);
  const retailerCount = preferences.selectedRetailers.length;
  const categoryCount = preferences.selectedCategories.length;
  const interestCount = preferences.productInterests.length;
  const hasSavedPreferences = retailerCount + categoryCount + interestCount > 0;

  const savedParts = [];
  if (retailerCount > 0) {
    savedParts.push(`${retailerCount} ${retailerCount === 1 ? "retailer" : "retailers"}`);
  }
  if (categoryCount > 0) {
    savedParts.push(`${categoryCount} ${categoryCount === 1 ? "category" : "categories"}`);
  }
  if (interestCount > 0) {
    savedParts.push(
      `${interestCount} product ${interestCount === 1 ? "interest" : "interests"}`,
    );
  }

  let savedSummary = "No preferences saved yet. Start with the stores and categories that fit your week.";
  if (isLoading) {
    savedSummary = "Checking your saved preferences…";
  } else if (hasSavedPreferences) {
    savedSummary = `${savedParts.join(" · ")} saved for your next demo collection.`;
  }

  return (
    <div className="dashboard">
      <section className="dashboard-welcome" aria-labelledby="dashboard-heading">
        <div className="dashboard-welcome__copy">
          <p className="eyebrow">Welcome to Grocery Bunny</p>
          <h1 id="dashboard-heading">A gentler way to find your weekly grocery deals.</h1>
          <p className="dashboard-welcome__lede">
            This is your home for personalized demo grocery deals. Set your store and category
            preferences, then gather on-sale sample deals into one thoughtful collection.
          </p>

          <div className="dashboard-paths" aria-label="How Grocery Bunny will work">
            <div className="dashboard-path">
              <span className="dashboard-path__number">1</span>
              <span>
                <strong>Set your preferences</strong>
                <small>Pick the stores and categories you care about.</small>
              </span>
            </div>
            <span className="dashboard-path__line" aria-hidden="true" />
            <div className="dashboard-path">
              <span className="dashboard-path__number">2</span>
              <span>
                <strong>Generate your deals</strong>
                <small>See matching weekly finds gathered in one place.</small>
              </span>
            </div>
          </div>
        </div>

        <div className="dashboard-welcome__art">
          <BotanicalSprig className="dashboard-welcome__sprig dashboard-welcome__sprig--left" />
          <BotanicalSprig
            className="dashboard-welcome__sprig dashboard-welcome__sprig--right"
            flip
          />
          <BunnyMascot pose="welcoming" loading="eager" />
          <span className="dashboard-welcome__tag">
            <Icon name="sprig" size={15} />
            Fresh finds, gathered gently
          </span>
        </div>
      </section>

      <section className="generate-panel" aria-labelledby="generate-heading">
        <BotanicalSprig className="generate-panel__sprig" />
        <div className="generate-panel__copy">
          <p className="generate-panel__eyebrow">Your main stop</p>
          <h2 id="generate-heading">Generate My Deals</h2>
          <p>
            Demo deals are matched to the retailers and grocery preferences you choose, then
            gathered into one collection for you to browse.
          </p>
          <div className="generate-panel__actions">
            <Link to="/deals" className="button button--light">
              Generate My Deals
              <Icon name="arrow" size={18} />
            </Link>
            <span className="generate-panel__status">
              <Icon name="sprig" size={15} />
              Local demo deals only — not live offers
            </span>
          </div>
          <p className="generate-panel__fineprint">
            This opens the demo generation flow. Results use local sample deals, not live
            retailer data.
          </p>
        </div>
        <div className="generate-panel__emblem" aria-hidden="true">
          <Illustration name="grocery-basket" decorative className="generate-panel__basket" />
        </div>
      </section>

      <div className="dashboard-split">
        <section className="preferences-prompt" aria-labelledby="preferences-heading">
          <div className="preferences-prompt__top">
            <span className="step-tag">Step one</span>
            <span className="preferences-prompt__icon" aria-hidden="true">
              <Icon name="sliders" size={22} />
            </span>
          </div>
          <h2 id="preferences-heading">Tell us what belongs in your basket.</h2>
          <p className="preferences-prompt__text">
            Choose the retailers you shop and the grocery categories you care about. These
            choices help personalize your demo deal collections, so each one feels more like yours.
          </p>

          <p className="preferences-prompt__saved" aria-live="polite">
            <Icon name={hasSavedPreferences ? "check" : "leaf"} size={14} />
            {savedSummary}
          </p>

          <div className="preferences-chips" aria-hidden="true">
            <span>
              <Icon name="home" size={15} />
              Retailers you shop
            </span>
            <span>
              <Icon name="leaf" size={15} />
              Categories you love
            </span>
          </div>

          <Link to="/preferences" className="button button--secondary">
            {hasSavedPreferences ? "Edit My Preferences" : "Set My Preferences"}
            <Icon name="arrow" size={17} />
          </Link>
          <p className="dashboard-small-note">Changes save in this browser for your next demo collection.</p>
        </section>

        <section className="collections-preview" aria-labelledby="collections-heading">
          <div className="collections-preview__header">
            <div>
              <p className="eyebrow">Recent collections</p>
              <h2 id="collections-heading">Your saved finds, kept close.</h2>
            </div>
            <span className="collections-preview__mark" aria-hidden="true">
              <Icon name="bookmark" size={20} />
            </span>
          </div>

          {recentCollections.length > 0 ? (
            <ul className="collections-recent" aria-label="Recent saved collections">
              {recentCollections.map((collection) => (
                <li key={collection.id}>
                  <Link
                    to={`/collections/${encodeURIComponent(collection.id)}`}
                    className="collections-recent__link"
                  >
                    <span className="collections-recent__icon" aria-hidden="true">
                      <Icon name="bookmark" size={16} />
                    </span>
                    <span className="collections-recent__copy">
                      <strong>{collection.name}</strong>
                      <small>
                        {formatCount(collection.items.length, "deal")} · Saved{" "}
                        {formatDate(collection.savedAt) ?? "recently"}
                      </small>
                    </span>
                    <Icon name="arrow" size={15} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="collections-empty">
              <div className="collections-empty__art" aria-hidden="true">
                <Illustration
                  name="grocery-basket"
                  decorative
                  className="collections-empty__illustration"
                />
              </div>
              <p className="collections-empty__title">Nothing saved just yet.</p>
              <p>
                When you generate deals and press Save Collection, it will wait for you here
                with the prices and details you chose.
              </p>
            </div>
          )}

          {savedCollections.length > 0 && (
            <p className="collections-preview__summary">
              {formatCount(savedCollections.length, "saved collection")} kept in this browser.
            </p>
          )}

          <div className="collections-preview__footer">
            <Link to="/collections" className="text-link">
              Visit Saved Collections
              <Icon name="arrow" size={15} />
            </Link>
            <span className="collections-preview__note">
              Saved in this browser only, not synced to an account.
            </span>
          </div>
        </section>
      </div>

      <section className="retailers-section" aria-labelledby="retailers-heading">
        <div className="retailers-section__header">
          <div>
            <p className="eyebrow">Planned retailer sources</p>
            <h2 id="retailers-heading">Four stores, one future basket.</h2>
          </div>
          <span className="retailers-section__status">Planned sources only</span>
        </div>

        <ul className="retailer-list">
          {RETAILER_OPTIONS.map((retailer, index) => (
            <li key={retailer.name} className={`retailer-tile retailer-tile--${retailer.tone}`}>
              <div className="retailer-tile__top">
                <span className="retailer-tile__number">0{index + 1}</span>
                <span className="retailer-tile__icon" aria-hidden="true">
                  <Icon name={retailer.icon} size={19} />
                </span>
              </div>
              <h3>{retailer.name}</h3>
              <p>Planned grocery source</p>
              <span className="retailer-tile__badge">Planned</span>
            </li>
          ))}
        </ul>

        <p className="retailers-section__footnote">
          These are planned retailer sources for future live deal collections. They are not
          active integrations yet, and no partnership is implied.
        </p>
      </section>
    </div>
  );
}
