import { useState } from "react";
import Icon from "./Icon.jsx";

const MASCOT_ILLUSTRATIONS = new Set([
  "bunny-default",
  "bunny-welcoming",
  "bunny-grocery-basket",
  "bunny-searching",
  "bunny-thinking",
  "bunny-holding-groceries",
  "bunny-celebrating",
  "bunny-resting",
]);

const PORTRAIT_ILLUSTRATIONS = new Set([
  ...MASCOT_ILLUSTRATIONS,
  "bunny-gardening",
  "bunny-arranging-groceries",
  "bunny-discovering-deals",
  "bunny-empty-basket",
  "bunny-organizing-collections",
  "bunny-shopping-cart",
]);

export default function Illustration({
  name,
  alt = "",
  decorative = false,
  className = "",
  loading = "lazy",
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    if (decorative) return null;

    return (
      <span
        className={`illustration illustration--fallback${className ? ` ${className}` : ""}`}
        role="img"
        aria-label={alt}
      >
        <Icon name="sprig" size={34} />
      </span>
    );
  }

  const isPortrait = PORTRAIT_ILLUSTRATIONS.has(name);
  const folder = MASCOT_ILLUSTRATIONS.has(name) ? "mascot" : "illustrations";

  return (
    <img
      className={`illustration${className ? ` ${className}` : ""}`}
      src={`/images/${folder}/${name}.png`}
      width={isPortrait ? "900" : "1000"}
      height={isPortrait ? "1200" : "1000"}
      alt={decorative ? "" : alt}
      aria-hidden={decorative ? "true" : undefined}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
