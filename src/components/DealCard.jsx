import { useState } from "react";
import { CATEGORY_OPTIONS, RETAILER_OPTIONS } from "../preferences/preferencesData.js";
import { formatCurrency, formatDate } from "../deals/dealFormatting.js";
import { getDealPromotionCondition } from "../deals/dealCollection.js";
import { getDealSavings, hasReliableRegularPrice } from "../deals/dealPricing.js";
import Icon from "./Icon.jsx";

const retailerById = new Map(RETAILER_OPTIONS.map((item) => [item.id, item]));
const categoryById = new Map(CATEGORY_OPTIONS.map((item) => [item.id, item]));

function resolveRetailer(deal) {
  const known = retailerById.get(deal.retailerId);
  const provided = typeof deal.retailer === "object" && deal.retailer ? deal.retailer : null;
  const name =
    deal.retailerName ??
    provided?.name ??
    known?.name ??
    (typeof deal.retailer === "string" ? deal.retailer : "Retailer");
  const tone = deal.retailerTone ?? provided?.tone ?? known?.tone ?? "sage";
  return { name, tone };
}

function resolveCategory(deal) {
  const known = categoryById.get(deal.categoryId);
  const provided = typeof deal.category === "object" && deal.category ? deal.category : null;
  const label =
    deal.categoryLabel ??
    provided?.label ??
    known?.label ??
    (typeof deal.category === "string" ? deal.category : "Grocery");
  const icon = deal.categoryIcon ?? provided?.icon ?? known?.icon ?? "tag";
  return { label, icon };
}

// Reusable deal card. It reads only generic deal fields, so backend-provided
// deals can replace fixture deals later without changing this component.
export default function DealCard({ deal, rank }) {
  const [failedImageUrl, setFailedImageUrl] = useState(null);
  const retailer = resolveRetailer(deal);
  const category = resolveCategory(deal);
  const isDemo = deal.isDemo === true;
  const titleId = `deal-title-${String(deal.id ?? deal.name ?? "deal").replace(/[^a-zA-Z0-9_-]/g, "-")}`;
  const promotionCondition = getDealPromotionCondition(deal);
  const matchedInterests = deal.ranking?.matchedInterests ?? [];
  const reliableRegularPrice = hasReliableRegularPrice(deal);
  const savings = getDealSavings(deal);
  const expiration = formatDate(deal.expiresAt ?? deal.expirationDate);
  const metaParts = [deal.brand, deal.size].filter(Boolean);
  const rawImageUrl = deal.imageUrl ?? deal.image ?? null;
  const imageUrl =
    typeof rawImageUrl === "string" && rawImageUrl.trim() ? rawImageUrl.trim() : null;
  const showImage = Boolean(imageUrl) && failedImageUrl !== imageUrl;

  let regularPriceNote = null;
  if (!reliableRegularPrice) {
    const hasRegularValue = deal.regularPrice !== null && deal.regularPrice !== undefined;
    regularPriceNote = hasRegularValue
      ? isDemo
        ? "Sample regular price not reliable"
        : "Regular price not reliable"
      : isDemo
        ? "Sample regular price not available"
        : "Regular price not available";
  }

  return (
    <article className="deal-card" aria-labelledby={titleId}>
      <div
        className={`deal-card__art deal-card__art--${retailer.tone}${
          showImage ? " deal-card__art--image" : ""
        }`}
      >
        {showImage ? (
          <img
            className="deal-card__image"
            src={imageUrl}
            alt={deal.imageAlt ?? deal.name}
            loading="lazy"
            onError={() => setFailedImageUrl(imageUrl)}
          />
        ) : (
          <span className="deal-card__placeholder" aria-hidden="true">
            <Icon name={category.icon} size={38} />
          </span>
        )}
        <span className="deal-card__demo">{isDemo ? "Demo deal" : "Deal"}</span>
        {rank ? (
          <span className="deal-card__rank" aria-label={`Relevance rank ${rank}`}>
            #{rank}
          </span>
        ) : null}
      </div>

      <div className="deal-card__body">
        <p className="deal-card__retailer">
          <span className={`deal-card__dot deal-card__dot--${retailer.tone}`} aria-hidden="true" />
          {retailer.name}
          {isDemo && <span className="deal-card__retailer-note">· sample offer</span>}
        </p>

        <h3 id={titleId}>{deal.name}</h3>

        {metaParts.length > 0 && <p className="deal-card__meta">{metaParts.join(" · ")}</p>}

        <div className="deal-card__price-row">
          <strong className="deal-card__price">{formatCurrency(deal.salePrice)}</strong>
          {reliableRegularPrice ? (
            <>
              <span className="deal-card__regular">
                <span className="visually-hidden">Sample regular price </span>
                <s>{formatCurrency(deal.regularPrice)}</s>
              </span>
              <span className="deal-card__savings">
                {isDemo ? "Sample savings " : "Savings "}
                {formatCurrency(savings.amount)} ({savings.percent}%)
              </span>
            </>
          ) : (
            <span className="deal-card__no-regular">{regularPriceNote}</span>
          )}
        </div>

        {matchedInterests.length > 0 && (
          <p className="deal-card__match">
            <Icon name="check" size={13} />
            Matches your interest: {matchedInterests.join(", ")}
          </p>
        )}

        {promotionCondition && (
          <p className="deal-card__condition">
            <Icon name="tag" size={13} />
            <span>
              <strong>Promotion condition:</strong> {promotionCondition}
            </span>
          </p>
        )}

        {expiration && (
          <p className="deal-card__expiration">
            <Icon name="calendar" size={13} />
            <span>
              <strong>{isDemo ? "Sample valid through" : "Valid through"}:</strong> {expiration}
            </span>
          </p>
        )}

        {!showImage && (
          <p className="deal-card__placeholder-note">
            <Icon name="tag" size={12} />
            Image placeholder
          </p>
        )}

        <div className="deal-card__footer">
          <span>{category.label}</span>
          <span>{isDemo ? "Demo price" : "Sale price"}</span>
        </div>
      </div>
    </article>
  );
}
