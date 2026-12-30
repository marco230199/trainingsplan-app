/**
 * Computer speichern Kommazahlen leicht ungenau (0.1 + 0.2 = 0.30000000000000004).
 * Diese winzige Toleranz verhindert, dass z. B. 1,9999999999 auf 1 abgerundet wird.
 */
const FLOAT_TOLERANCE = 1e-9;

export function floorTolerant(value: number): number {
  return Math.floor(value + FLOAT_TOLERANCE);
}

/** Rundet auf das nächste Vielfache von step, z. B. 73,4 kg bei 2,5er-Schritten auf 72,5 kg. */
export function roundToStep(value: number, step: number): number {
  return cleanFloat(Math.round(value / step + FLOAT_TOLERANCE) * step);
}

/** Entfernt Rechenreste wie 0.30000000000000004. */
export function cleanFloat(value: number): number {
  return Number(value.toFixed(9));
}
