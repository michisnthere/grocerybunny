import { useState } from "react";
import Icon from "./Icon.jsx";

const POSES = new Set([
  "default",
  "welcoming",
  "grocery-basket",
  "searching",
  "thinking",
  "holding-groceries",
  "celebrating",
  "resting",
]);

const DEFAULT_ALT = {
  default: "Grocery Bunny sitting with a gentle smile",
  welcoming: "Grocery Bunny waving hello",
  "grocery-basket": "Grocery Bunny holding a wicker basket of fresh vegetables",
  searching: "Grocery Bunny peeking curiously into a basket of vegetables",
  thinking: "Grocery Bunny sitting thoughtfully with a paw near its chin",
  "holding-groceries": "Grocery Bunny carrying a small bundle of groceries",
  celebrating: "Grocery Bunny celebrating with raised paws and sparkles",
  resting: "Grocery Bunny resting with its eyes gently closed",
};

export default function BunnyMascot({
  pose = "default",
  className = "",
  alt,
  decorative = false,
  loading = "lazy",
}) {
  const [failed, setFailed] = useState(false);
  const safePose = POSES.has(pose) ? pose : "default";
  const imageAlt = alt ?? DEFAULT_ALT[safePose];

  if (failed) {
    return (
      <span
        className={`bunny-mascot bunny-mascot--fallback${className ? ` ${className}` : ""}`}
        role={decorative ? undefined : "img"}
        aria-label={decorative ? undefined : imageAlt}
        aria-hidden={decorative ? "true" : undefined}
      >
        <Icon name="sprig" size={36} />
      </span>
    );
  }

  return (
    <img
      className={`bunny-mascot${className ? ` ${className}` : ""}`}
      src={`/images/mascot/bunny-${safePose}.png`}
      width="900"
      height="1200"
      alt={decorative ? "" : imageAlt}
      aria-hidden={decorative ? "true" : undefined}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
