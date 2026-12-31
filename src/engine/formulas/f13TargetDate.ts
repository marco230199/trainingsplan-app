import { cleanFloat, floorTolerant } from "../numeric";
import type { FormulaMeta } from "../types";

export const F13_META: FormulaMeta = {
  id: "F13",
  name: "Schritte bis zum Zieldatum",
  description:
    "Fallen Trainings aus, verteilt die App den restlichen Weg auf die Trainings, die bis zum Zieldatum noch möglich sind. Die Schritte werden dadurch größer, nie kleiner als geplant.",
  expression:
    "Mögliche Trainings = abgerundet(Tage bis zum Ziel × Trainings pro Woche / 7) + 1, Schritt = Restweg / mögliche Trainings",
  evidence: "annahme",
  sourceIds: [],
  validity:
    "Reine Verteilung, keine Studie. Ob größere Schritte für dich passen, kann die Formel nicht beurteilen. Das Volumen steigt dadurch nicht schneller.",
};

const DAYS_PER_WEEK = 7;

/** Formel F13: So oft ist die Übung bis zum Ziel noch möglich, heute eingerechnet. 0 nach dem Ziel. */
export function possibleTrainings(daysLeft: number, trainingsPerWeek: number): number {
  if (daysLeft < 0) return 0;
  return floorTolerant((daysLeft * trainingsPerWeek) / DAYS_PER_WEEK) + 1;
}

/**
 * Formel F13: nächste Stelle im Plan, in Wochen. Reichen die Trainings für normale Schritte,
 * bleibt es dabei. Beim letzten möglichen Training ist genau das Ende erreicht.
 */
export function stepTowardsTarget(
  from: number,
  end: number,
  normalStep: number,
  possible: number,
): number {
  const step = possible > 0 ? Math.max(normalStep, (end - from) / possible) : normalStep;
  return cleanFloat(from + step);
}
