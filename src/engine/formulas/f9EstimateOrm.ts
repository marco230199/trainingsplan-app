import type { FormulaMeta } from "../types";
import { intensityForReps } from "./f1PossibleReps";
import type { RepCurveId } from "./repCurves";

export const F9_META: FormulaMeta = {
  id: "F9",
  name: "ORM schätzen",
  description:
    "Rechnet aus einem Gewicht und den damit maximal geschafften Wiederholungen auf das ORM zurück. Das Ergebnis ist ein Vorschlag, den du bestätigst.",
  expression: "ORM = Gewicht / Intensität, Intensität aus der Umkehrung von F1",
  evidence: "abgeleitet",
  sourceIds: ["S1", "S10"],
  validity:
    "Setzt voraus, dass der Satz bis zum Muskelversagen ging. Bei mehr als 10 Wiederholungen ist die Schätzung ungenauer. S10 untersuchte Bankdrücken und Beinpresse und leitete die Grenze für andere Schätzformeln her.",
};

export interface OrmEstimate {
  ormKg: number;
  intensity: number;
  lowAccuracy: boolean;
}

export interface OrmEstimateInput {
  curveId: RepCurveId;
  /** Systemlast, bei Klimmzügen also Körpergewicht plus Zusatzgewicht. */
  loadKg: number;
  maxReps: number;
  /** Ab mehr Wiederholungen gilt die Schätzung als ungenauer. */
  accurateUpToReps: number;
}

/** Formel F9, Umkehrung von F1, Quellen S1 und S10: orm = load / p */
export function estimateOrm(input: OrmEstimateInput): OrmEstimate {
  const intensity = intensityForReps(input.curveId, input.maxReps);
  return {
    ormKg: input.loadKg / intensity,
    intensity,
    lowAccuracy: input.maxReps > input.accurateUpToReps,
  };
}
