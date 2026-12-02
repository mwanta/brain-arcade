// Builds one level's stream off the main thread (see useLookalikesGame). The same pure
// buildLevel() runs here, so a level is identical whichever thread built it.
import { buildLevel } from './stream.js';

self.onmessage = (event) => {
  try {
    const built = buildLevel(event.data);
    self.postMessage({ items: built.items });
  } catch (error) {
    self.postMessage({ error: error?.message || String(error) });
  }
};
