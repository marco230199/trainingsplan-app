import type { EngineExercise } from "../engine/types";

export interface ExerciseTemplate extends EngineExercise {
  name: string;
  /** Einseitig: ORM, Gewicht, Wiederholungen und Volumen gelten pro Seite. */
  unilateral: boolean;
}

const DIRECT = 1;
const INDIRECT = 0.5;

/** Startübungen. Die Zuordnung zu Muskelgruppen ist eine Annahme und später in der App änderbar. */
export const DEFAULT_EXERCISES: readonly ExerciseTemplate[] = [
  {
    id: "bench-press",
    name: "Bankdrücken",
    curveId: "bench",
    weightStepKg: 2.5,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { Brust: DIRECT, Trizeps: INDIRECT, "Vordere Schulter": INDIRECT },
  },
  {
    id: "pull-up",
    name: "Klimmzüge",
    curveId: "general",
    weightStepKg: 2.5,
    bodyweightFactor: 1,
    unilateral: false,
    muscleShares: { Rücken: DIRECT, Bizeps: INDIRECT },
  },
  {
    id: "shoulder-press",
    name: "Schulterdrücken",
    curveId: "general",
    weightStepKg: 2.5,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { "Vordere Schulter": DIRECT, "Seitliche Schulter": INDIRECT, Trizeps: INDIRECT },
  },
  {
    id: "lateral-raise",
    name: "Seitheben",
    curveId: "general",
    weightStepKg: 1,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { "Seitliche Schulter": DIRECT },
  },
  {
    id: "biceps-curl",
    name: "Bizepscurls",
    curveId: "general",
    weightStepKg: 1,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { Bizeps: DIRECT },
  },
  {
    id: "squat",
    name: "Squat",
    curveId: "general",
    weightStepKg: 2.5,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { Quadrizeps: DIRECT, Gesäß: DIRECT },
  },
  {
    id: "deadlift",
    name: "Deadlift",
    curveId: "general",
    weightStepKg: 2.5,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: {
      "Hintere Oberschenkel": DIRECT,
      Gesäß: DIRECT,
      Rücken: INDIRECT,
      Quadrizeps: INDIRECT,
    },
  },
  {
    id: "bulgarian-split-squat",
    name: "Bulgarian Split Squats",
    curveId: "general",
    weightStepKg: 2,
    bodyweightFactor: 0,
    unilateral: true,
    muscleShares: { Quadrizeps: DIRECT, Gesäß: DIRECT },
  },
  {
    id: "calf-raise",
    name: "Waden",
    curveId: "general",
    weightStepKg: 2.5,
    bodyweightFactor: 0,
    unilateral: false,
    muscleShares: { Waden: DIRECT },
  },
];
