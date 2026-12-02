// Small line icons for Lookalikes, drawn on a 24-unit grid in currentColor. Decorative by
// default: every icon sits next to a text label.
const PATHS = {
  // New: a sparkle
  new: (
    <>
      <path d="M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z" />
      <path d="M18.5 15.5c.25 1.6 1 2.35 2.5 2.5-1.5.25-2.25 1-2.5 2.5-.25-1.5-1-2.25-2.5-2.5 1.5-.15 2.25-.9 2.5-2.5Z" />
    </>
  ),
  // Lookalike: two overlapping outlines
  lookalike: (
    <>
      <path d="M9.5 5.5c3 0 5.5 2.6 5.5 6.2s-2.5 6.8-5.5 6.8S4 15.3 4 11.7s2.5-6.2 5.5-6.2Z" />
      <path
        d="M14.5 5.5c3 0 5.5 2.6 5.5 6.2s-2.5 6.8-5.5 6.8S9 15.3 9 11.7s2.5-6.2 5.5-6.2Z"
        strokeDasharray="2.2 2"
      />
    </>
  ),
  // Seen: an eye
  seen: (
    <>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  cross: <path d="m6.5 6.5 11 11m0-11-11 11" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  pause: <path d="M9 6v12M15 6v12" />,
  play: <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />,
  quit: (
    <>
      <path d="M14 4.5H6.5v15H14" />
      <path d="m15.5 8 4 4-4 4M19.5 12H10" />
    </>
  ),
  arrow: <path d="M5 12h13.5M13 6.5l5.5 5.5-5.5 5.5" />,
  retry: (
    <>
      <path d="M19 12a7 7 0 1 1-2.05-4.95" />
      <path d="M19.5 4.5v4h-4" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.6v.2" />
    </>
  ),
  star: <path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6L12 4Z" />,
  flag: (
    <>
      <path d="M6 20.5v-16" />
      <path d="M6 5h10.5l-2 3.5 2 3.5H6" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" />
      <path d="M5 19 13 11" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5c3-1 5.5-1 8 .8 2.5-1.8 5-1.8 8-.8v13c-3-1-5.5-1-8 .8-2.5-1.8-5-1.8-8-.8v-13Z" />
      <path d="M12 6.3v13" />
    </>
  ),
  chart: (
    <>
      <path d="M4.5 19.5h15" />
      <path d="m6 15 4-4.5 3 2.5 5-6" />
    </>
  ),
  loop: (
    <>
      <path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3L19.5 9" />
      <path d="M19.5 4.5V9H15" />
      <path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3L4.5 15" />
      <path d="M4.5 19.5V15H9" />
    </>
  ),
  menu: <path d="M5 7h14M5 12h14M5 17h14" />,
  skip: <path d="M6 6l7 6-7 6V6Zm9 0v12" />,
  // habitat glyphs
  sprout: (
    <>
      <path d="M12 20v-8" />
      <path d="M12 12c0-4 2.5-6 6.5-6 0 4-2.5 6-6.5 6Z" />
      <path d="M12 14.5c0-3-2-4.5-5.5-4.5 0 3 2 4.5 5.5 4.5Z" />
    </>
  ),
  drop: <path d="M12 3.5c3.5 4.2 6 7.2 6 10.2a6 6 0 0 1-12 0c0-3 2.5-6 6-10.2Z" />,
  tree: (
    <>
      <path d="M12 3.5 6.5 11h3L5.5 16.5h13L14.5 11h3L12 3.5Z" />
      <path d="M12 16.5v4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.8" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.5 1.5M16.5 16.5 18 18M6 18l1.5-1.5M16.5 7.5 18 6" />
    </>
  ),
  wave: (
    <>
      <path d="M3.5 9c2-2 4-2 6 0s4 2 6 0 3-1.5 5-.5" />
      <path d="M3.5 14.5c2-2 4-2 6 0s4 2 6 0 3-1.5 5-.5" />
    </>
  ),
  peak: <path d="m3 19 6-10 3.5 5.5L15 11l6 8H3Z" />,
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z" />,
  snow: (
    <path d="M12 3.5v17M4.6 7.75l14.8 8.5M4.6 16.25l14.8-8.5M9.5 5.2 12 7.5l2.5-2.3M9.5 18.8l2.5-2.3 2.5 2.3" />
  ),
};

/**
 * @param {{ name: keyof typeof PATHS, size?: number, className?: string, title?: string }} props
 *   With `title` the icon is announced; otherwise it is hidden from assistive tech.
 */
export default function Icon({ name, size = 20, className = '', title }) {
  return (
    <svg
      className={`la-icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : 'true'}
    >
      {PATHS[name] ?? null}
    </svg>
  );
}
