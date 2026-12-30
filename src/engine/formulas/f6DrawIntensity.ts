import { cleanFloat, floorTolerant } from "../numeric";
import type { Rng } from "../rng";
import type { FormulaMeta } from "../types";

export const F6_META: FormulaMeta = {
  id: "F6",
  name: "Intensität auslosen",
  description:
    "Lost für jede Übung in jedem Training eine Intensität aus einem festen Raster aus. Wird bis zum Muskelversagen trainiert, scheint Muskelaufbau weitgehend unabhängig von der Last zu sein, Kraftzuwachs dagegen nicht.",
  expression: "Intensität = zufälliger Wert aus dem Raster von Minimum bis Maximum",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Bereich der Intensität", evidence: "abgeleitet" },
    { aspect: "Auslosen per Zufall (Vorgabe des Nutzers)", evidence: "annahme" },
  ],
  sourceIds: ["S7"],
  validity:
    "S7 wertete nur Training bis zum Muskelversagen aus. Dass zufällig wechselnde Intensitäten besser wirken als feste, ist damit nicht gezeigt.",
};

export interface IntensityRange {
  min: number;
  max: number;
  step: number;
}

/** Anzahl der möglichen Intensitäten, bei 70 bis 80 % in 2,5er-Schritten also 5. */
export function gridSize({ min, max, step }: IntensityRange): number {
  return floorTolerant((max - min) / step) + 1;
}

/** Formel F6, Quelle S7 für den Bereich, Zufall als Annahme. Jeder Rasterwert ist gleich wahrscheinlich. */
export function drawIntensity(range: IntensityRange, rng: Rng): number {
  const position = Math.floor(rng.next() * gridSize(range));
  return cleanFloat(range.min + position * range.step);
}
