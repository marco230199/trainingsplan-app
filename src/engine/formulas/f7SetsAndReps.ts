import { roundToStep } from "../numeric";
import type { EngineExercise, FormulaMeta, Hint, SetsAndReps } from "../types";
import { possibleReps } from "./f1PossibleReps";
import { workReps } from "./f2WorkReps";

export const F7_META: FormulaMeta = {
  id: "F7",
  name: "Sätze und Wiederholungen aus Volumen und Intensität",
  description:
    "Rundet das Gewicht auf den Gewichtsschritt und verteilt das Zielvolumen auf Sätze. Passt es nicht in wenige Sätze, steigt die Satzzahl. Es gibt keine Obergrenze.",
  expression:
    "Gewicht = gerundet(Intensität × ORM), Wiederholungen = gerundet(Zielvolumen / Gewicht), Sätze = aufgerundet(Wiederholungen / Arbeitswiederholungen), mindestens die Mindestsatzzahl",
  evidence: "abgeleitet",
  evidenceParts: [
    { aspect: "Aufteilung in Sätze (reine Rechnung)", evidence: "abgeleitet" },
    { aspect: "3 Minuten Pause als Standard", evidence: "abgeleitet" },
  ],
  sourceIds: ["S8"],
  validity:
    "Berücksichtigt nicht, dass die möglichen Wiederholungen von Satz zu Satz sinken. Deshalb werden 3 Minuten Pause empfohlen: Beim Bankdrücken waren mit 3 oder 5 Minuten mehr Wiederholungen möglich als mit 1 Minute (15 trainierte Männer).",
};

export interface SetsAndRepsInput {
  exercise: EngineExercise;
  ormKg: number;
  targetVolumeKg: number;
  /** Ausgeloste Intensität als Anteil. */
  intensity: number;
  bodyweightKg: number;
  minSets: number;
  repsInReserve: number;
}

/** Nur ein Schutz vor Absturz bei Tippfehlern wie 250 % Steigerung pro Woche, keine Trainingsregel. */
const MAX_COMPUTABLE_SETS = 10_000;

/** Wird sichtbar gemeldet. Der Plan wird nicht stillschweigend verändert. */
export class PlanNotComputableError extends Error {}

/** Formel F7, reine Rechnung. */
export function planSetsAndReps(input: SetsAndRepsInput): SetsAndReps {
  const { exercise, ormKg, targetVolumeKg, intensity } = input;
  const { loadKg, externalLoadKg, hints } = chooseLoad(
    exercise,
    intensity * ormKg,
    input.bodyweightKg,
  );

  if (intensity > 1) hints.push({ code: "aboveOrm", intensity });

  const actualIntensity = loadKg / ormKg;
  const maxReps = possibleReps(exercise.curveId, actualIntensity);
  const repsLimit = workReps(maxReps, input.repsInReserve);

  const totalReps = Math.max(1, Math.round(targetVolumeKg / loadKg));
  const sets = Math.min(totalReps, Math.max(input.minSets, Math.ceil(totalReps / repsLimit)));

  if (!(sets <= MAX_COMPUTABLE_SETS)) {
    throw new PlanNotComputableError(
      "Mindestens ein Training hätte mehr als 10.000 Sätze einer Übung und lässt sich nicht berechnen. Prüfe Volumensteigerung, Startvolumen, ORM und Planlänge.",
    );
  }

  return {
    exerciseId: exercise.id,
    ormKg,
    targetVolumeKg,
    drawnIntensity: intensity,
    actualIntensity,
    loadKg,
    externalLoadKg,
    possibleReps: maxReps,
    workReps: repsLimit,
    repsPerSet: distributeReps(totalReps, sets),
    plannedVolumeKg: totalReps * loadKg,
    hints,
  };
}

/** Rundet nur das aufgelegte Gewicht. Das Körpergewicht lässt sich nicht runden. */
function chooseLoad(exercise: EngineExercise, targetLoadKg: number, bodyweightKg: number) {
  const bodyLoadKg = exercise.bodyweightFactor * bodyweightKg;
  const hints: Hint[] = [];

  let externalLoadKg = Math.max(0, roundToStep(targetLoadKg - bodyLoadKg, exercise.weightStepKg));
  if (targetLoadKg < bodyLoadKg) {
    hints.push({ code: "belowBodyweight", targetLoadKg, bodyLoadKg });
  }
  // Ein Gewicht von 0 kg ohne Körpergewicht ergäbe kein Volumen, daher gilt der kleinste Schritt.
  if (bodyLoadKg + externalLoadKg === 0) {
    externalLoadKg = exercise.weightStepKg;
    hints.push({ code: "raisedToSmallestStep", targetLoadKg, loadKg: externalLoadKg });
  }
  return { loadKg: bodyLoadKg + externalLoadKg, externalLoadKg, hints };
}

/** Verteilt gleichmäßig, die ersten Sätze bekommen den Rest: 37 auf 4 wird 10, 9, 9, 9. */
export function distributeReps(totalReps: number, sets: number): number[] {
  const base = Math.floor(totalReps / sets);
  const remainder = totalReps % sets;
  return Array.from({ length: sets }, (_, index) => (index < remainder ? base + 1 : base));
}
