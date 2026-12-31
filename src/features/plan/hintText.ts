import { formatKg, formatNumber, formatPercent } from "../../engine/format";
import type { CourseRise } from "../../engine/plan/course";
import type { Hint } from "../../engine/types";

/** Texte zu den Hinweisen aus F7 und F8. Sie ändern nichts am Plan. */
export function hintText(hint: Hint, exerciseName: (id: string) => string): string {
  switch (hint.code) {
    case "belowBodyweight":
      return `Die vorgesehene Last (${formatKg(hint.targetLoadKg, 1)}) liegt unter deinem Körpergewicht. Geplant ist ohne Zusatzgewicht, die Intensität ist dadurch höher.`;
    case "raisedToSmallestStep":
      return `Die vorgesehene Last (${formatKg(hint.targetLoadKg, 1)}) ergäbe gerundet 0 kg. Geplant ist der kleinste Gewichtsschritt, ${formatKg(hint.loadKg)}.`;
    case "aboveOrm":
      return `Vorgesehen sind ${formatPercent(hint.intensity)} deines ORM, also mehr als die Prognose für eine einzelne Wiederholung.`;
    case "targetDateJump":
      return `Damit du dein Zieldatum erreichst, steigt die Intensität auf einmal von ${formatPercent(hint.from)} auf ${formatPercent(hint.to)}.`;
    case "manySetsPerExercise":
      return `${exerciseName(hint.exerciseId)}: ${hint.sets} Sätze, mehr als ${formatNumber(hint.threshold)}.`;
    case "manySetsPerMuscle":
      return `${hint.muscle}: ${formatNumber(hint.sets)} Sätze, mehr als ${formatNumber(hint.threshold)}. Indirekte Sätze zählen halb.`;
  }
}

export function riseText({ kind, week, from, to }: CourseRise): string {
  const label = kind === "intensity" ? "Die Intensität" : "Das Volumen";
  return `Woche ${week + 1}: ${label} steigt deutlich, von höchstens ${formatPercent(from)} auf ${formatPercent(to)}.`;
}
