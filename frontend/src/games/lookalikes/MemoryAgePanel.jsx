import { useMemo } from 'react';
import Icon from './Icons.jsx';
import MemoryTrend from './MemoryTrend.jsx';
import { memoryAgeView } from './memoryAgeView.js';

const AXIS_W = 320;
const AXIS_PAD = 14;
const PEAK_AGE = 22;

const asText = (chip) => (typeof chip === 'string' ? chip : (chip?.text ?? chip?.label ?? ''));
const asParagraphs = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(asText).filter(Boolean);
  if (typeof value === 'object') return asParagraphs(value.paragraphs ?? value.text);
  return [String(value)];
};

/** The 80% range on an age axis, with the estimate and the real-age marker. */
function RangeBar({ memoryAge, realAge, norm }) {
  const { estimate, low, high, at_peak: atPeak } = memoryAge;
  const lo = Math.floor(Math.min(norm?.age_min ?? 18, low, realAge ?? 99, 18) / 5) * 5;
  const hi = Math.ceil(Math.max(norm?.age_max ?? 80, high, realAge ?? 0) / 5) * 5;
  const x = (age) => AXIS_PAD + ((age - lo) / (hi - lo || 1)) * (AXIS_W - 2 * AXIS_PAD);
  const ticks = [];
  for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) ticks.push(t);
  const barLow = atPeak ? lo : low;
  const barHigh = atPeak ? Math.max(PEAK_AGE, high ?? PEAK_AGE) : high;
  const label = atPeak
    ? `Memory age range: ${PEAK_AGE} or younger.`
    : `Memory age range ${Math.round(low)} to ${Math.round(high)}, estimate ${Math.round(estimate)}.`;
  return (
    <svg
      className="la-range"
      viewBox={`0 0 ${AXIS_W} 62`}
      role="img"
      aria-label={`${label}${Number.isFinite(realAge) ? ` Your age: ${realAge}.` : ''}`}
    >
      <line className="la-range-axis" x1={AXIS_PAD} x2={AXIS_W - AXIS_PAD} y1="30" y2="30" />
      {ticks.map((t) => (
        <g key={t}>
          <line className="la-range-tick" x1={x(t)} x2={x(t)} y1="26" y2="34" />
          <text className="la-range-tick-text" x={x(t)} y="52" textAnchor="middle">
            {t}
          </text>
        </g>
      ))}
      <rect
        className="la-range-band"
        x={x(barLow)}
        y="22"
        width={Math.max(4, x(barHigh) - x(barLow))}
        height="16"
        rx="8"
      />
      {!atPeak && <circle className="la-range-dot" cx={x(estimate)} cy="30" r="6" />}
      {Number.isFinite(realAge) && (
        <g className="la-range-you">
          <line x1={x(realAge)} x2={x(realAge)} y1="12" y2="40" />
          <text x={x(realAge)} y="9" textAnchor="middle">
            you {realAge}
          </text>
        </g>
      )}
    </svg>
  );
}

function Scores({ current }) {
  const detail = current?.detail_score;
  if (!current || (current.rec === null && current.ldi === null && !Number.isFinite(detail))) {
    return null;
  }
  const pct = (v) => (Number.isFinite(v) ? `${Math.round(v * 100)}` : '–');
  return (
    <dl className="la-ma-scores">
      {Number.isFinite(detail) && (
        <div>
          <dt>Detail score</dt>
          <dd>{pct(detail)}</dd>
        </div>
      )}
      <div>
        <dt>Spotting repeats</dt>
        <dd>{pct(current.rec)}</dd>
      </div>
      <div>
        <dt>Telling twins apart</dt>
        <dd>{pct(current.ldi)}</dd>
      </div>
    </dl>
  );
}

/**
 * The memory-age reading from GET /players/:id/stats/memory-age. All wording comes from
 * memoryAgeView(); this component only lays it out.
 *
 * @param {{ state: 'waiting' | 'loading' | 'ready' | 'error', data?: object | null,
 *   onRetry?: () => void, compact?: boolean }} props `waiting`: the play is still saving.
 */
export default function MemoryAgePanel({ state, data = null, onRetry, compact = false }) {
  const view = useMemo(
    () => (state === 'ready' && data ? memoryAgeView(data, { realAge: data.real_age }) : null),
    [state, data]
  );
  const status = state === 'ready' && data ? data.status : state;
  const realAge = Number.isFinite(data?.real_age) ? data.real_age : null;
  const memoryAge = data?.memory_age;
  const hasEstimate = Number.isFinite(memoryAge?.estimate);

  return (
    <section
      className={`la-ma${compact ? ' is-compact' : ''}`}
      data-la-memory-age-status={status}
      aria-labelledby="la-ma-title"
      aria-busy={state === 'loading' || state === 'waiting' ? 'true' : undefined}
    >
      <header className="la-ma-head">
        <span className="la-ma-icon" aria-hidden="true">
          <Icon name="book" size={18} />
        </span>
        <h3 id="la-ma-title" className="la-ma-title">
          Memory age
        </h3>
        {view && data.status === 'provisional' && <span className="la-chip">Early reading</span>}
      </header>

      {(state === 'waiting' || state === 'loading') && (
        <div className="la-ma-wait">
          <span className="la-skeleton la-skeleton-line" />
          <span className="la-skeleton la-skeleton-bar" />
          <p className="la-muted">
            {state === 'waiting'
              ? 'Your reading appears once this run is saved.'
              : 'Reading your plays…'}
          </p>
        </div>
      )}

      {state === 'error' && (
        <div className="la-ma-error">
          <p>Your memory age couldn&apos;t be loaded just now.</p>
          {onRetry && (
            <button type="button" className="la-btn la-btn-small" onClick={onRetry}>
              <Icon name="retry" size={16} /> Try again
            </button>
          )}
        </div>
      )}

      {view && (
        <div className="la-ma-body">
          <p className={`la-ma-headline ${view.bandClass ? `is-${view.bandClass}` : ''}`}>
            {view.headline}
          </p>
          {hasEstimate && <RangeBar memoryAge={memoryAge} realAge={realAge} norm={data.norm} />}
          {view.rangeText && <p className="la-ma-line">{view.rangeText}</p>}
          {view.gapText && <p className="la-ma-line">{view.gapText}</p>}
          {!hasEstimate && <Scores current={data.current} />}
          {view.contextChips?.length > 0 && (
            <ul className="la-ma-chips" aria-label="Context for this reading">
              {view.contextChips.map((chip, i) => (
                <li key={i} className="la-chip la-chip--context">
                  <Icon name="info" size={14} /> {asText(chip)}
                </li>
              ))}
            </ul>
          )}
          {view.changeText && (
            <p className="la-ma-change" role="note">
              <Icon name="chart" size={16} /> {view.changeText}
            </p>
          )}
          {!compact && (
            <MemoryTrend history={data.history} realAge={realAge} trendText={view.trendText} />
          )}
          {view.trendText && <p className="la-ma-line la-muted">{view.trendText}</p>}
          <p className="la-ma-note">{view.note}</p>
          {!compact && asParagraphs(view.howItWorks).length > 0 && (
            <details className="la-ma-how">
              <summary>How this works</summary>
              {asParagraphs(view.howItWorks).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </details>
          )}
        </div>
      )}
    </section>
  );
}
