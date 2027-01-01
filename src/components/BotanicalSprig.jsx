import { useState } from "react";

export default function BotanicalSprig({ className = "", flip = false }) {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <img
      aria-hidden="true"
      alt=""
      className={`botanical-sprig${flip ? " botanical-sprig--flip" : ""}${className ? ` ${className}` : ""}`}
      src="/images/illustrations/botanical-sprigs.png"
      width="1000"
      height="1000"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
