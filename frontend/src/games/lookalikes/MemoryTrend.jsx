import { niceTicks } from '../../components/chartUtils.js';

const W = 320;
const H = 96;
const PAD = { left: 30, right: 10, top: 10, bottom: 18 };

/**
 * Memory age over plays: one point per play (its own reading), a whisker for its range, and a
 * dashed line at the player's real age. Hollow points are plays left out of the reading.
 *
 * @param {{ history: Array<{ play_id, memory_age, low, high, valid }>, realAge?: number | null,
 *   trendText?: string }} props
 */
export default function MemoryTrend({ history, realAge = null, trendText = '' }) {
  const points = (history ?? []).filter((h) => Number.isFinite(h.memory_age));
  if (points.length < 2) return null;

  const values = points.flatMap((p) => [
    p.memory_age,
    p.low ?? p.memory_age,
    p.high ?? p.memory_age,
  ]);
  if (Number.isFinite(realAge)) values.push(realAge);
  // Ticks from the decade below the lowest value (niceTicks counts from 0, so shift it).
  const lo = Math.floor(Math.min(...values) / 10) * 10;
  const shown = niceTicks(Math.max(...values) - lo, 3, true).map((t) => t + lo);
  const yMin = shown[0];
  const yMax = shown.at(-1);
  const y = (v) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - PAD.top - PAD.bottom);
  const x = (i) =>
    PAD.left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - PAD.left - PAD.right);
  const line = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.memory_age).toFixed(1)}`)
    .join(' ');
  const summary = `Memory age over your last ${points.length} plays: ${points
    .map((p) => Math.round(p.memory_age))
    .join(', ')}.${trendText ? ` ${trendText}` : ''}`;

  return (
    <figure className="la-trend">
      <figcaption className="la-trend-caption">Your readings, play by play</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="la-trend-svg" role="img" aria-label={summary}>
        {shown.map((t) => (
          <g key={t}>
            <line className="la-trend-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="la-trend-tick" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {Number.isFinite(realAge) && realAge >= yMin && realAge <= yMax && (
          <g>
            <line
              className="la-trend-real"
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(realAge)}
              y2={y(realAge)}
            />
            <text className="la-trend-real-label" x={PAD.left + 4} y={y(realAge) - 4}>
              your age {realAge}
            </text>
          </g>
        )}
        {points.map((p, i) =>
          Number.isFinite(p.low) && Number.isFinite(p.high) ? (
            <line
              key={`w${p.play_id ?? i}`}
              className="la-trend-whisker"
              x1={x(i)}
              x2={x(i)}
              y1={y(Math.min(p.high, yMax))}
              y2={y(Math.max(p.low, yMin))}
            />
          ) : null
        )}
        <path className="la-trend-line" d={line} />
        {points.map((p, i) => (
          <circle
            key={p.play_id ?? i}
            className={`la-trend-dot${p.valid === false ? ' is-invalid' : ''}`}
            cx={x(i)}
            cy={y(p.memory_age)}
            r="4"
          />
        ))}
        <text className="la-trend-tick" x={PAD.left} y={H - 3}>
          first
        </text>
        <text className="la-trend-tick" x={W - PAD.right} y={H - 3} textAnchor="end">
          latest
        </text>
      </svg>
    </figure>
  );
}
