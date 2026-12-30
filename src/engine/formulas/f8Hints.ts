import type { EngineExercise, FormulaMeta, Hint } from "../types";

export const F8_META: FormulaMeta = {
  id: "F8",
  name: "Hinweise auf viele Sätze und große Sprünge",
  description:
    "Markiert Trainings mit ungewöhnlich vielen Sätzen. Der Plan wird dadurch nicht verändert. Sätze, die eine Muskelgruppe nur indirekt trainieren, zählen halb. Markiert werden auch große Anstiege von Intensität oder Volumen gegenüber den Wochen davor.",
  expression:
    "Hinweis, wenn Sätze pro Übung, Sätze pro Muskelgruppe oder der Anstieg gegenüber den Wochen davor über der Schwelle liegen",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Mehr als 6 Sätze einer Übung", evidence: "annahme" },
    { aspect: "Mehr als 11 Sätze pro Muskelgruppe", evidence: "abgeleitet" },
    { aspect: "Große Anstiege zwischen den Wochen", evidence: "annahme" },
    { aspect: "Zuordnung von Übungen zu Muskelgruppen", evidence: "annahme" },
  ],
  sourceIds: ["S9"],
  validity:
    "S9 ist ein Preprint ohne Peer-Review. Ab etwa 11 Sätzen pro Training war dort ein weiterer Zuwachs beim Muskelaufbau nicht mehr zuverlässig nachweisbar. Dass mehr Sätze schaden, zeigt die Studie nicht.",
};

export interface HintThresholds {
  maxSetsPerExercise: number;
  maxSetsPerMuscle: number;
}

/** Formel F8, Quelle S9 und Annahme. Liefert nur Hinweise und ändert nichts am Plan. */
export function sessionHints(
  performed: { exercise: EngineExercise; sets: number }[],
  thresholds: HintThresholds,
): Hint[] {
  const setsPerExercise = new Map<string, number>();
  const setsPerMuscle = new Map<string, number>();
  for (const { exercise, sets } of performed) {
    addTo(setsPerExercise, exercise.id, sets);
    for (const [muscle, share] of Object.entries(exercise.muscleShares)) {
      addTo(setsPerMuscle, muscle, sets * share);
    }
  }

  const hints: Hint[] = [];
  for (const [exerciseId, sets] of setsPerExercise) {
    const threshold = thresholds.maxSetsPerExercise;
    if (sets > threshold) hints.push({ code: "manySetsPerExercise", exerciseId, sets, threshold });
  }
  for (const [muscle, sets] of setsPerMuscle) {
    const threshold = thresholds.maxSetsPerMuscle;
    if (sets > threshold) hints.push({ code: "manySetsPerMuscle", muscle, sets, threshold });
  }
  return hints;
}

function addTo(totals: Map<string, number>, key: string, amount: number): void {
  totals.set(key, (totals.get(key) ?? 0) + amount);
}
