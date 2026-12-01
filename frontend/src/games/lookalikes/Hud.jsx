import Icon from './Icons.jsx';

/** Plain words for each lure bin, from the farthest (5) to the closest (1). */
export const BIN_WORDS = {
  5: 'Three parts',
  4: 'Two parts',
  3: 'One big part',
  2: 'One small part',
  1: 'One tiny tweak',
};

function Progress({ done, total, label }) {
  const fraction = total ? Math.min(1, done / total) : 0;
  return (
    <div className="la-progress">
      <span className="la-hud-label">{label}</span>
      <span className="la-progress-count">
        <span className="la-sr-only">Creature </span>
        {done}
        <span className="la-progress-of">
          <span className="la-sr-only"> of</span>
          <span aria-hidden="true"> / </span>
          {total}
        </span>
      </span>
      <span className="la-progress-track" aria-hidden="true">
        <span className="la-progress-fill" style={{ transform: `scaleX(${fraction})` }} />
      </span>
    </div>
  );
}

function Slips({ slips, maxErrors }) {
  const pips = Math.max(maxErrors, slips);
  const left = Math.max(0, maxErrors - slips);
  const text =
    slips > maxErrors
      ? `${slips} slips, more than the ${maxErrors} allowed`
      : `${left} ${left === 1 ? 'slip' : 'slips'} left of ${maxErrors}`;
  return (
    <div className="la-slips">
      <span className="la-hud-label">Slips</span>
      <span className="la-pips" aria-hidden="true">
        {Array.from({ length: pips }, (_, i) => (
          <span
            key={i}
            className={`la-pip${i < slips ? ' is-used' : ''}${i >= maxErrors ? ' is-over' : ''}`}
          >
            {i < slips && <Icon name="cross" size={12} />}
          </span>
        ))}
      </span>
      <span className="la-sr-only">{text}</span>
    </div>
  );
}

function Closeness({ bin }) {
  return (
    <div className="la-closeness">
      <span className="la-hud-label">Lookalikes</span>
      <span className="la-closeness-meter" aria-hidden="true">
        {[5, 4, 3, 2, 1].map((b) => (
          <span key={b} className={`la-closeness-step${b >= bin ? ' is-on' : ''}`} />
        ))}
      </span>
      <span className="la-closeness-text">{BIN_WORDS[bin]}</span>
    </div>
  );
}

function HudButton({ icon, label, action, onClick, disabled, pressed }) {
  return (
    <button
      type="button"
      className="la-hud-btn"
      data-la-action={action}
      onClick={onClick}
      aria-disabled={disabled ? 'true' : undefined}
      aria-pressed={pressed}
    >
      <Icon name={icon} size={20} />
      <span className="la-hud-btn-text">{label}</span>
    </button>
  );
}

/**
 * The top bar: where you are, slips, and the always-visible Pause and Quit.
 *
 * @param {{ mode: string, title: string, subtitle?: string, progress?: { done, total },
 *   slips?: number, maxErrors?: number | null, practice?: { bin, right, total } | null,
 *   paused: boolean, canPause: boolean, onPause: () => void, onResume: () => void,
 *   onQuit: () => void, extra?: ReactNode }} props
 */
export default function Hud({
  title,
  subtitle,
  progress,
  slips = 0,
  maxErrors = null,
  practice = null,
  paused,
  canPause,
  onPause,
  onResume,
  onQuit,
  quitLabel = 'Quit',
  extra,
}) {
  return (
    <header className="la-hud">
      <div className="la-hud-where">
        <p className="la-hud-title">{title}</p>
        {subtitle && <p className="la-hud-subtitle">{subtitle}</p>}
      </div>
      <div className="la-hud-meters">
        {progress && (
          <Progress done={progress.done} total={progress.total} label={progress.label} />
        )}
        {maxErrors !== null && <Slips slips={slips} maxErrors={maxErrors} />}
        {practice && <Closeness bin={practice.bin} />}
        {practice && (
          <div className="la-practice-score">
            <span className="la-hud-label">Right</span>
            <span className="la-progress-count">
              {practice.right}
              <span className="la-progress-of">
                <span className="la-sr-only"> of</span>
                <span aria-hidden="true"> / </span>
                {practice.total}
              </span>
            </span>
          </div>
        )}
      </div>
      <div className="la-hud-actions">
        {extra}
        {onPause && (
          <HudButton
            icon={paused ? 'play' : 'pause'}
            label={paused ? 'Resume' : 'Pause'}
            action={paused ? 'resume' : 'pause'}
            onClick={paused ? onResume : canPause ? onPause : undefined}
            disabled={!paused && !canPause}
          />
        )}
        <HudButton icon="quit" label={quitLabel} action="quit" onClick={onQuit} />
      </div>
    </header>
  );
}

export { HudButton };
