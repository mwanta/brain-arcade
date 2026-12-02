import { GRID_CELLS, TILE_COLORS } from './logic.js';

// The 3x3 board. Without onTap it is just a picture (used by the tutorial).
export default function TileGrid({ lit, wrong, tapped, active, onTap, label, small }) {
  return (
    <div
      className={`sr-grid${active ? ' sr-active' : ''}${small ? ' sr-grid-small' : ''}`}
      role="group"
      aria-label={label}
    >
      {Array.from({ length: GRID_CELLS }, (_, cell) => {
        const classes = ['sr-tile'];
        if (lit === cell) classes.push('lit');
        if (wrong === cell) classes.push('wrong');
        if (tapped === cell) classes.push('tapped');
        return (
          <button
            key={cell}
            type="button"
            className={classes.join(' ')}
            style={{ '--tile-color': TILE_COLORS[cell] }}
            onClick={onTap ? () => onTap(cell) : undefined}
            disabled={!active}
            tabIndex={onTap ? undefined : -1}
            aria-label={`Tile ${cell + 1}`}
          />
        );
      })}
    </div>
  );
}
