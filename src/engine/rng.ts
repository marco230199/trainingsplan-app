/** Zufallsgenerator mit Seed: gleicher Seed, gleiche Zahlenfolge. */
export interface Rng {
  /** Gleichverteilte Zahl von 0 (einschließlich) bis 1 (ausschließlich). */
  next(): number;
  /**
   * Eigener Generator für einen Schlüssel wie "Woche 2, Tag A, Bankdrücken".
   * Dadurch ändert eine zusätzliche Übung nicht die Auslosung aller anderen.
   */
  derive(key: string): Rng;
}

/** Macht aus einem Text eine 32-Bit-Zahl (Verfahren: FNV-1a mit Nachmischung). */
function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** Verfahren: mulberry32. Für Pläne völlig ausreichend, nicht für Verschlüsselung. */
export function createRng(seed: string): Rng {
  let state = hashText(seed);
  return {
    next() {
      state = (state + 0x6d2b79f5) | 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
    },
    derive: (key) => createRng(`${seed}/${key}`),
  };
}
