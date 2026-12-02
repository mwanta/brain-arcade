// The levels as stops along a road: passed ones use the go colour, the current one is ringed.
export default function RouteMap({ total, passed, current = null }) {
  return (
    <div className="sl-route" role="img" aria-label={`${passed} of ${total} levels passed`}>
      {Array.from({ length: total }, (_, i) => i + 1).map((level) => (
        <span
          key={level}
          className={`sl-stop ${level <= passed ? 'sl-stop-passed' : ''} ${level === current ? 'sl-stop-current' : ''}`}
        >
          {level}
        </span>
      ))}
    </div>
  );
}
