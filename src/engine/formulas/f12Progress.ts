import { cleanFloat } from "../numeric";
import type { FormulaMeta } from "../types";

export const F12_META: FormulaMeta = {
  id: "F12",
  name: "Fortschritt von Training zu Training",
  description:
    "Verteilt die Steigerung einer Woche auf die Trainings einer Übung. Gezählt wird für jede Übung einzeln. ORM-Prognose und steigendes Volumen wachsen nur mit absolvierten Trainings. Intensität und sinkendes Volumen folgen der Stelle im Plan, auch wenn Trainings ausgefallen sind.",
  expression:
    "t = absolvierte Trainings der Übung / geplante Trainings der Übung pro Woche. Damit rechnen F3, F5 und F10 statt mit ganzen Wochen.",
  evidence: "annahme",
  sourceIds: [],
  validity:
    "Annahme, keine Studie. Jedes Training zählt gleich viel, egal wie lange das letzte her ist. Wer häufiger trainiert als geplant, steigert sich in der App deshalb schneller.",
};

/**
 * Wie viel ein absolviertes Training zum Fortschritt beiträgt, 0 bis 1.
 * Später soll hier die Pause zum vorigen Training einfließen. Bis dahin zählt jedes voll.
 */
const PROGRESS_FACTOR = 1;

/** Formel F12, Annahme: Fortschritt eines Trainings in Wochen. */
export function progressPerTraining(trainingsPerWeek: number): number {
  return PROGRESS_FACTOR / trainingsPerWeek;
}

/** Stelle im Plan in Wochen: das wievielte Training einer Übung in welcher Woche. Beides ab 0. */
export function plannedPosition(week: number, indexInWeek: number, trainingsPerWeek: number): number {
  return cleanFloat(week + indexInWeek / trainingsPerWeek);
}
