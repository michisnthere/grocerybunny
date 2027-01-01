import { NavLink } from "react-router-dom";
import Icon from "./Icon.jsx";
import { primaryNavigation, upcomingNavigation } from "../navigation.js";

export function NavigationList({ onNavigate }) {
  return (
    <>
      <p className="nav__label">Your garden</p>
      <ul className="nav__list">
        {primaryNavigation.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) => `nav-link${isActive ? " is-active" : ""}`}
            >
              <span className="nav-link__icon">
                <Icon name={item.icon} size={19} />
              </span>
              <span className="nav-link__text">
                <span className="nav-link__title">{item.label}</span>
                <span className="nav-link__hint">{item.hint}</span>
              </span>
            </NavLink>
          </li>
        ))}
      </ul>

      <p className="nav__label nav__label--spaced">Growing soon</p>
      <ul className="nav__list nav__list--upcoming">
        {upcomingNavigation.map((item) => (
          <li key={item.label} className="nav-link nav-link--upcoming" aria-disabled="true">
            <span className="nav-link__icon">
              <Icon name={item.icon} size={19} />
            </span>
            <span className="nav-link__text">
              <span className="nav-link__title">{item.label}</span>
              <span className="nav-link__hint">{item.hint}</span>
            </span>
            <span className="soon-badge">Soon</span>
          </li>
        ))}
      </ul>
    </>
  );
}
