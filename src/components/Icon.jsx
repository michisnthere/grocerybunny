const iconPaths = {
  home: (
    <>
      <path d="M3.5 10.8 12 3.8l8.5 7" />
      <path d="M5.6 9.6v9.2a1 1 0 0 0 1 1h3.2v-5.4h4.4v5.4h3.2a1 1 0 0 0 1-1V9.6" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h5M13 7h7M4 17h9M17 17h3" />
      <circle cx="11" cy="7" r="2.2" />
      <circle cx="15" cy="17" r="2.2" />
    </>
  ),
  tag: (
    <>
      <path d="M20.5 13.2 13.2 20.5a1.5 1.5 0 0 1-2.1 0L3.8 13.2V3.8h9.4l7.3 7.3a1.5 1.5 0 0 1 0 2.1Z" />
      <circle cx="8" cy="8" r="1.3" />
    </>
  ),
  bookmark: <path d="M6.5 3.8h11a1 1 0 0 1 1 1v15.5l-6.5-4-6.5 4V4.8a1 1 0 0 1 1-1Z" />,
  list: (
    <>
      <path d="M8 6.5h11M8 12h11M8 17.5h11" />
      <circle cx="4.2" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.2" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.2" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  compare: (
    <>
      <path d="M4 7h14M14.5 3.8 17.8 7l-3.3 3.2" />
      <path d="M20 17H6M9.5 13.8 6.2 17l3.3 3.2" />
    </>
  ),
  seasonal: (
    <>
      <circle cx="12" cy="12" r="3.7" />
      <path d="M12 3.3v2.2M12 18.5v2.2M3.3 12h2.2M18.5 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  leaf: (
    <>
      <path d="M19.5 4.2c-8.6-.4-14.2 3-15 9.6-.2 1.9.6 3.7 2 5 1.1-6.5 4.8-9.8 10.8-11-5 2.7-8.4 6.4-9.5 11.6 6.8 1 11-3.6 11.7-15.2Z" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14M13.5 6.8 18.8 12l-5.3 5.2" />
    </>
  ),
  sprig: (
    <>
      <path d="M12 21V8" />
      <path d="M12 13c-4-.2-6.4-2-7-5.5 3.8-.3 6.2 1.4 7 5.5ZM12 17c4-.2 6.4-2 7-5.5-3.8-.3-6.2 1.4-7 5.5ZM12 9c-2.8-.1-4.5-1.4-5-3.8C9.7 5 11.4 6.2 12 9Z" />
    </>
  ),
  check: <path d="m5 12.5 4.2 4.2L19 6.8" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="15" rx="2.2" />
      <path d="M8 3.5v3.4M16 3.5v3.4M4 10.2h16" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  produce: (
    <>
      <path d="M12 8c-3.2-2-7 .3-7 4.8 0 4.2 3 7.2 7 7.2s7-3 7-7.2C19 8.3 15.2 6 12 8Z" />
      <path d="M12 8c0-2.2 1-3.8 3-4.8" />
    </>
  ),
  meat: (
    <>
      <path d="M4 12c3.2-4.2 8.2-4.8 12-2l4-2.8-1.4 5.4L20 18l-4-2.8C12.2 17.4 7.2 16.8 4 12Z" />
      <circle cx="8" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  dairy: <path d="M12 3.2c3.2 0 6 5.4 6 9.8a6 6 0 0 1-12 0c0-4.4 2.8-9.8 6-9.8Z" />,
  bakery: (
    <>
      <path d="M5.5 11.2A4.2 4.2 0 0 1 9.7 7h4.6a4.2 4.2 0 0 1 4.2 4.2v7.3h-13v-7.3Z" />
      <path d="M9 10.5c.8.8.8 1.7 0 2.5M12 10.5c.8.8.8 1.7 0 2.5M15 10.5c.8.8.8 1.7 0 2.5" />
    </>
  ),
  pantry: (
    <>
      <path d="M8 4h8v2.2l1 1.8v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l1-1.8V4Z" />
      <path d="M7 9h10M10 13h4" />
    </>
  ),
  frozen: (
    <>
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
      <path d="M9.5 5.2 12 7.4l2.5-2.2M9.5 18.8 12 16.6l2.5 2.2M5.2 10.2l3.2.6-.7-3.1M18.8 13.8l-3.2-.6.7 3.1M18.8 10.2l-3.2.6.7-3.1M5.2 13.8l3.2-.6-.7 3.1" />
    </>
  ),
  snacks: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="9" cy="9.2" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="10" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.2" cy="14.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="15" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  beverages: (
    <>
      <path d="M5 8h11v7.2A3.8 3.8 0 0 1 12.2 19H8.8A3.8 3.8 0 0 1 5 15.2V8Z" />
      <path d="M16 9.5h1.3a2.3 2.3 0 0 1 0 4.6H16M8.5 5.2v1.4M12 4.2v2.4" />
    </>
  ),
  household: (
    <>
      <path d="M4.8 9.5h14.4L18 19H6L4.8 9.5Z" />
      <path d="M8.2 9.5a3.8 3.8 0 0 1 7.6 0M9 13h6" />
    </>
  ),
  personal: (
    <>
      <path d="M12 3.4c3 3.8 5.8 6.6 5.8 9.7A5.8 5.8 0 0 1 12 18.9a5.8 5.8 0 0 1-5.8-5.8c0-3.1 2.8-5.9 5.8-9.7Z" />
      <path d="M9.5 13.2a2.5 2.5 0 0 0 2.5 2.5" />
    </>
  ),
};

export default function Icon({ name, size = 20, className = "" }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {iconPaths[name] ?? iconPaths.leaf}
    </svg>
  );
}
