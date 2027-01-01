import { Link } from "react-router-dom";
import Icon from "./Icon.jsx";
import Illustration from "./Illustration.jsx";

export default function NotFoundPage() {
  return (
    <section className="not-found" aria-labelledby="not-found-heading">
      <div className="not-found__copy">
        <p className="eyebrow">Off the garden path</p>
        <h1 id="not-found-heading">This little path does not lead anywhere.</h1>
        <p className="not-found__lede">
          The page you were looking for is not part of Grocery Bunny. Head back to the dashboard
          to keep exploring the garden.
        </p>
        <div className="button-row">
          <Link className="button button--primary" to="/">
            Back to Dashboard
            <Icon name="arrow" size={17} />
          </Link>
        </div>
      </div>
      <Illustration
        name="bunny-searching"
        decorative
        className="not-found__illustration"
        loading="eager"
      />
    </section>
  );
}
