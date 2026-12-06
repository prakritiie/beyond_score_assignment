/** Small hand-drawn icon set, so no icon library is needed. */

const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  house: <path d="M4 11l8-7 8 7M6 9.5V20h4.5v-5h3v5H18V9.5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  card: <rect x="7" y="3.5" width="10" height="17" rx="2" transform="rotate(10 12 12)" />,
  player: (
    <>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" />
    </>
  ),
  pitch: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M4 12h16M9 3v3h6V3M9 21v-3h6v3" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  football: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8.2l3.6 2.6-1.4 4.2H9.8l-1.4-4.2zM12 8.2V3.6M15.6 10.8l4.4-1.4M14.2 15l2.7 3.8M9.8 15l-2.7 3.8M8.4 10.8L4 9.4" />
    </>
  ),
  cricket: (
    <>
      <path d="M14.5 3.5l6 6-9 9-3.2.2-2.8-2.8.2-3.2zM6 18l-2.5 2.5" />
      <circle cx="18.5" cy="18.5" r="2.2" />
    </>
  ),
  basketball: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5v17M6 6c4 3 4 9 0 12M18 6c-4 3-4 9 0 12" />
    </>
  ),
  kabaddi: (
    <>
      <circle cx="8" cy="6" r="2.2" />
      <circle cx="17" cy="8" r="2.2" />
      <path d="M5 20l3-6-1-4 4 2 3-1M12 20l-2-5M20 20l-2-5-2-3 2-1.5" />
    </>
  ),
  whistle: (
    <>
      <circle cx="9" cy="14" r="5.5" />
      <path d="M9 8.5h12v4h-6.8M12 4.5V6M7 4.8l.8 1.4" />
    </>
  ),
  flag: <path d="M6 21V4M6 5h11l-2.5 4L17 13H6" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  swap: <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 018 0v2.5" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
