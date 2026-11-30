// A small side-view car. Decoration only.
export default function Car({ className = '' }) {
  return (
    <svg className={`sl-car ${className}`} viewBox="0 0 64 30" aria-hidden="true">
      <path
        d="M4 23V16q0-3 4-4l8-1 8-7q2-2 5-2h12q4 0 6 3l5 6 7 2q3 1 3 4v6z"
        className="sl-car-body"
      />
      <path d="M20 11l6-5.5q1-1 3-1h4v6.5zM36 4.5h5q2 0 3.5 2l3.5 4.5H36z" fill="#bfe3ff" />
      <rect x="57" y="15" width="5" height="4" rx="1.5" fill="#fff3bf" />
      <rect x="3" y="16" width="3" height="4" rx="1" fill="#ff6b6b" />
      <circle cx="17" cy="23" r="5.5" fill="#10131a" />
      <circle cx="17" cy="23" r="2.3" fill="#adb5bd" />
      <circle cx="48" cy="23" r="5.5" fill="#10131a" />
      <circle cx="48" cy="23" r="2.3" fill="#adb5bd" />
    </svg>
  );
}
