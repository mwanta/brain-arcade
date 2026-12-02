// A city street at dusk with lights hanging over the road. The backdrop never moves, so it
// doesn't pull attention away from the lights during a round.
const BUILDINGS = [
  // x, width, height
  [0, 70, 70],
  [76, 48, 112],
  [130, 80, 58],
  [216, 54, 96],
  [276, 92, 44],
  [374, 50, 122],
  [430, 74, 74],
  [510, 46, 104],
  [562, 88, 54],
  [656, 56, 118],
  [718, 82, 66],
];

const WINDOWS = BUILDINGS.flatMap(([x, width, height], building) => {
  const windows = [];
  for (let left = x + 8; left + 8 <= x + width - 6; left += 16) {
    for (let up = 14; up + 10 <= height - 6; up += 18) {
      // A fixed scatter of lit windows.
      if ((left * 7 + up * 13 + building * 5) % 5 < 2) windows.push([left, 220 - height + up]);
    }
  }
  return windows;
});

const STARS = [
  [40, 30],
  [118, 62],
  [196, 22],
  [262, 54],
  [338, 28],
  [452, 46],
  [530, 20],
  [604, 58],
  [760, 26],
];

export default function StreetScene({ className = '', children, road }) {
  return (
    <div className={`sl-scene ${className}`}>
      <svg
        className="sl-skyline"
        viewBox="0 0 800 220"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        {STARS.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.4" fill="#fff" opacity="0.6" />
        ))}
        {BUILDINGS.map(([x, width, height]) => (
          <rect key={x} x={x} y={220 - height} width={width} height={height} fill="#1b2145" />
        ))}
        {WINDOWS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="7" height="9" fill="#c9a86a" opacity="0.4" />
        ))}
      </svg>
      <div className="sl-lights">{children}</div>
      <div className="sl-street" aria-hidden="true">
        {road}
      </div>
    </div>
  );
}
