// The first time a font face (family, weight, style) lays out text, the browser loads the face
// and looks up fallbacks for odd glyphs. That cost lands as a 60-120 ms layout on whichever card
// first uses it (the first creature, the first review, the level-done card, the summary). This
// draws every face the game uses once, one face per idle slot, in a hidden box, so no card pays
// for it inside a level. The stacks mirror --la-serif and --la-mono in lookalikes.css.
const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif";
const MONO = "ui-monospace, 'Cascadia Mono', 'SF Mono', Menlo, Consolas, monospace";
const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SAMPLE =
  'Abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 .,:;!?\'"()+-=/% \u00b7 \u2026 \u2013 \u2248 \u2019';

const FACES = [];
for (const family of [SANS, SERIF, MONO]) {
  for (const weight of [400, 500, 600, 700, 800]) FACES.push({ family, weight, style: 'normal' });
}
FACES.push({ family: SERIF, weight: 500, style: 'italic' });

let started = false;

function idle(fn) {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(fn, { timeout: 500 });
  } else {
    window.setTimeout(fn, 60);
  }
}

/** Starts the warm-up once per page load; later calls do nothing. */
export function warmFonts() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText =
    'position:fixed;left:-9999px;top:0;width:600px;visibility:hidden;pointer-events:none;contain:layout paint;';
  document.body.appendChild(box);
  let next = 0;
  const step = () => {
    // Never inside a level: wait it out.
    if (
      document.querySelector('.la-game[data-la-phase="showing"], .la-game[data-la-phase="ack"]')
    ) {
      window.setTimeout(() => idle(step), 400);
      return;
    }
    const face = FACES[next];
    next += 1;
    if (face) {
      const p = document.createElement('p');
      p.style.cssText = `margin:0;font:${face.style} ${face.weight} 16px/1.3 ${face.family};`;
      p.textContent = SAMPLE;
      box.appendChild(p);
      // Reading a size lays the line out now, in this idle slot.
      void p.offsetWidth;
      idle(step);
    } else {
      box.remove();
    }
  };
  idle(step);
}
