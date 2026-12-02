import { useMemo, useState } from 'react';
import { createRng } from '../drift/random.js';
import Creature from './Creature.jsx';
import { FAMILIES, describe, distance, encode, randomCreature } from './creatures.js';
import { makeLure } from './lures.js';
import './lookalikes.css';

const BINS = [5, 4, 3, 2, 1];
const ALL_FAMILIES = FAMILIES.map((f) => f.id);

/**
 * Dev-only page (/dev/lookalikes-gallery): seeded sources with one lure per bin, each drawn at
 * 160 px, for checking the art by eye and for the harness's pixel-difference check. Each cell
 * carries data-la-gallery-* attributes: the code, the role (source or lure), the bin and the
 * source's code.
 */
export default function CreatureGallery() {
  const [seed, setSeed] = useState(20261201);
  const [rows, setRows] = useState(8);
  const samples = useMemo(() => {
    const rng = createRng(seed);
    return Array.from({ length: rows }, (_, i) => {
      const source = randomCreature(rng, { families: [ALL_FAMILIES[i % ALL_FAMILIES.length]] });
      const lures = BINS.map((bin) => {
        const lure = makeLure(rng, source, bin);
        return { bin, creature: lure, code: encode(lure), d: distance(source, lure) };
      });
      return { source, code: encode(source), lures };
    });
  }, [seed, rows]);

  return (
    <section className="la-landing la-gallery" data-la-gallery="ready">
      <h1>Lookalikes creature gallery (dev)</h1>
      <p>
        <label>
          Seed{' '}
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value) || 1)}
          />
        </label>{' '}
        <label>
          Rows{' '}
          <input
            type="number"
            min="1"
            max="40"
            value={rows}
            onChange={(e) => setRows(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
          />
        </label>
      </p>
      {samples.map((s) => (
        <ul key={s.code} className="la-gallery-grid">
          {[{ bin: null, creature: s.source, code: s.code, d: 0 }, ...s.lures].map((c) => (
            <li
              key={`${c.bin}-${c.code}`}
              className="la-gallery-cell"
              data-la-gallery-code={c.code}
              data-la-gallery-role={c.bin === null ? 'source' : 'lure'}
              data-la-gallery-bin={c.bin ?? ''}
              data-la-gallery-source={s.code}
              title={describe(c.creature)}
            >
              <div className="la-gallery-art">
                <Creature creature={c.creature} code={c.code} />
              </div>
              <span className="la-small">
                {c.bin === null
                  ? FAMILIES[c.creature.family].name
                  : `Bin ${c.bin} · d ${c.d.toFixed(2)}`}
              </span>
              <code>{c.code}</code>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
