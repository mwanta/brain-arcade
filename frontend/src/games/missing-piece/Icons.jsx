// Small line icons drawn in currentColor on a 24-unit grid. Decorative: the text next to each
// icon carries the meaning.
const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  cross: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  clock: 'M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  flame:
    'M12 21c-3.9 0-6.5-2.6-6.5-6.1 0-2.6 1.5-4.6 3.2-6.2.4 1.6 1.3 2.6 2.3 3 0-3.2 1.1-6 3.5-8.2.3 3.4 4 5.4 4 10.6C18.5 18.1 15.9 21 12 21z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
  arrow: 'M5 12h13M13 6.5l5.5 5.5-5.5 5.5',
  back: 'M19 12H6M11 6.5L5.5 12l5.5 5.5',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z',
  sparkle: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18',
  timer: 'M10 2.5h4M12 8.5v4.5M19.5 13.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z',
};

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      className={`mp-icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
