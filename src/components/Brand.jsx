import { Link } from "react-router-dom";
import BunnyMascot from "./BunnyMascot.jsx";

export default function Brand({ compact = false }) {
  return (
    <Link className={`brand${compact ? " brand--compact" : ""}`} to="/" aria-label="Grocery Bunny home">
      <BunnyMascot
        pose="default"
        decorative
        loading="eager"
        className={`brand__mascot${compact ? " brand__mascot--compact" : ""}`}
      />
      <span className="brand__text">
        <span className="brand__name">Grocery Bunny</span>
        {!compact && <span className="brand__tagline">Weekly deals, gently gathered</span>}
      </span>
    </Link>
  );
}
