import { useState } from 'react';
import MissingPieceGame from './MissingPieceGame.jsx';

// A random 31-bit seed, so each visit gets fresh practice puzzles.
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

/**
 * Untimed practice: endless puzzles at a chosen level, with hints and full explanations. No
 * session is opened and nothing is saved.
 *
 * @param {{ levels: object[], startLevelIndex?: number, onExit: () => void }} props
 */
export default function PracticeMode({ levels, startLevelIndex = 0, onExit }) {
  const [seed] = useState(randomSeed);
  return (
    <MissingPieceGame
      levels={levels}
      runSeed={seed}
      mode="practice"
      practiceLevelIndex={Math.min(Math.max(0, startLevelIndex), levels.length - 1)}
      onExit={onExit}
    />
  );
}
