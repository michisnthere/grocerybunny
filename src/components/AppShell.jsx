import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import Brand from "./Brand.jsx";
import BotanicalSprig from "./BotanicalSprig.jsx";
import Icon from "./Icon.jsx";
import { NavigationList } from "./NavigationList.jsx";
import { getCurrentNavigationItem, primaryNavigation } from "../navigation.js";

export default function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const current = getCurrentNavigationItem(location.pathname);
  const menuButtonRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <aside className="sidebar">
        <div className="sidebar__brand">
          <Brand />
        </div>

        <nav className="nav" aria-label="Primary navigation">
          <NavigationList />
        </nav>

        <div className="sidebar__note">
          <BotanicalSprig className="sidebar__sprig" />
          <p className="sidebar__note-quote">“A softer way to plan the weekly shop.”</p>
          <span className="sidebar__note-meta">
            <Icon name="leaf" size={13} />
            Demo preview
          </span>
        </div>
      </aside>

      <div className="app-column">
        <header className="topbar">
          <div className="topbar__mobile-brand">
            <Brand compact />
          </div>

          <div className="topbar__heading">
            <span className="topbar__overline">{current?.overline ?? "Grocery Bunny"}</span>
            <span className="topbar__title">{current?.label ?? "Garden path"}</span>
          </div>

          <div className="topbar__actions">
            <span className="status-pill">
              <span className="status-pill__dot" aria-hidden="true" />
              Demo preview
            </span>
            <button
              ref={menuButtonRef}
              type="button"
              className="menu-button"
              aria-controls="mobile-navigation"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? "close" : "menu"} size={21} />
            </button>
          </div>
        </header>

        <main id="main-content" className="content" tabIndex={-1}>
          <Outlet />
        </main>

        <footer className="site-footer">
          <span>Grocery Bunny</span>
          <span>Local demo preview · Grown with care</span>
        </footer>
      </div>

      <div className={`drawer-layer${menuOpen ? " is-open" : ""}`}>
        <button
          type="button"
          className="drawer-backdrop"
          aria-label="Close navigation menu"
          onClick={closeMenu}
        />
        <aside
          id="mobile-navigation"
          className="drawer"
          aria-label="Mobile navigation menu"
          aria-hidden={!menuOpen}
        >
          <div className="drawer__header">
            <Brand compact />
            <button
              ref={closeButtonRef}
              type="button"
              className="drawer__close"
              aria-label="Close navigation menu"
              onClick={closeMenu}
            >
              <Icon name="close" size={19} />
            </button>
          </div>

          <nav className="drawer__nav" aria-label="Mobile primary navigation">
            <NavigationList onNavigate={() => setMenuOpen(false)} />
          </nav>

          <div className="drawer__note">
            <Icon name="leaf" size={15} />
            <span>A softer way to plan the weekly shop.</span>
          </div>
        </aside>
      </div>

      <nav className="mobile-tabs" aria-label="Mobile primary navigation">
        {primaryNavigation.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `mobile-tab${isActive ? " is-active" : ""}`}
            aria-label={item.label}
          >
            <span className="mobile-tab__icon">
              <Icon name={item.icon} size={19} />
            </span>
            <span>{item.shortLabel}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
