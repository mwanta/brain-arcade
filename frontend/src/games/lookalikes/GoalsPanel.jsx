import Icon from './Icons.jsx';
import { BIN_WORDS } from './goals.js';

/**
 * Secondary goals beside the level score: best detail score, the closest lookalikes caught and one
 * gentle goal for next time. Calm wording only; never a countdown or a warning.
 *
 * @param {{ detail: number | null, closestBin: number | null, goalText: string | null,
 *   loading?: boolean, compact?: boolean, className?: string }} props
 */
export default function GoalsPanel({
  detail,
  closestBin,
  goalText,
  loading = false,
  compact = false,
  className = '',
}) {
  return (
    <section
      className={`la-goals${compact ? ' is-compact' : ''} ${className}`}
      aria-labelledby="la-goals-title"
      data-la-goals
    >
      <h2 id="la-goals-title" className="la-goals-title">
        Small goals
      </h2>
      <dl className="la-goals-list">
        <div>
          <dt>
            <Icon name="chart" size={14} /> Best detail score
          </dt>
          <dd>{detail === null ? (loading ? '…' : 'Not yet') : detail}</dd>
        </div>
        <div>
          <dt>
            <Icon name="lookalike" size={14} /> Closest lookalikes caught
          </dt>
          <dd>{closestBin === null ? 'Not yet' : BIN_WORDS[closestBin]}</dd>
        </div>
      </dl>
      {goalText && (
        <p className="la-goals-next">
          <Icon name="flag" size={14} /> <span>{goalText}</span>
        </p>
      )}
    </section>
  );
}
