import type { ZodType } from "zod";
import type { RepCurveId } from "./formulas/repCurves";
import type { Rng } from "./rng";

/** Wie gut eine Aussage gestützt ist. Im Zweifel gilt "annahme". */
export type Evidence = "belegt" | "abgeleitet" | "annahme";

export interface FormulaMeta {
  id: string;
  name: string;
  /** Erklärung in einfachem Deutsch. */
  description: string;
  /** Die Formel als lesbarer Text. */
  expression: string;
  /** Gesamtstatus. Bei gemischter Evidenz steht hier der schwächste Teil. */
  evidence: Evidence;
  /** Aufschlüsselung, wenn einzelne Teile unterschiedlich gut gestützt sind. */
  evidenceParts?: { aspect: string; evidence: Evidence }[];
  /** Verweise auf sources.ts. Bei "annahme" darf die Liste leer sein. */
  sourceIds: string[];
  /** Wofür die Formel gilt und wofür nicht. */
  validity: string;
}

/** ORM in Woche t, ausgehend vom Startwert. Bewusst austauschbar. */
export interface OrmModel {
  predict(startOrm: number, week: number): number;
}

/** Anteil eines Satzes, der einer Muskelgruppe angerechnet wird: direkt 1, indirekt 0,5. */
export type MuscleShares = Record<string, number>;

/** Alles, was der Rechenkern über eine Übung wissen muss. */
export interface EngineExercise {
  id: string;
  curveId: RepCurveId;
  /** Kleinster Gewichtsschritt in kg. */
  weightStepKg: number;
  /** Anteil des Körpergewichts, der zur Last zählt (Klimmzüge: 1). */
  bodyweightFactor: number;
  muscleShares: MuscleShares;
}

export type StartVolume = { kind: "calculated" } | { kind: "manual"; volumeKg: number };

export interface PlanExerciseInput {
  exercise: EngineExercise;
  /** ORM in Planwoche 0 als Systemlast in kg. */
  startOrmKg: number;
  startVolume: StartVolume;
  /** Eigener Verlauf dieser Übung, gleich lang wie der Plan. Sonst gilt der Verlauf des Plans. */
  blocks?: PlanBlock[];
  /** Eigener Jahreszuwachs für diese Übung, sonst gilt der Wert des Planmodus. */
  yearlyOrmGain?: number;
}

/** Abweichung eines Tages vom Wochenwert, für schwere und leichte Tage. */
export interface DayShift {
  /** In Prozentpunkten des ORM: 0,05 macht aus 75 % 80 %. */
  intensity: number;
  /** Im Verhältnis zum Wochenwert: -0,1 macht aus 2.000 kg 1.800 kg. */
  volume: number;
}

export interface PlanDayInput {
  id: string;
  /** Reihenfolge der Übungen. Eine Übung darf an mehreren Tagen vorkommen. */
  exerciseIds: string[];
  /** Fehlt an Tagen ohne Abweichung. */
  shift?: DayShift;
}

/** Vorgabe für eine Woche eines eigenen Modus, beides als Anteil. */
export interface WeekValues {
  /** Anteil des ORM. */
  intensity: number;
  /** Anteil des Startvolumens. */
  volumeShare: number;
}

/** Abschnitt eines Plans: ein Planmodus für eine bestimmte Zahl von Wochen. */
export interface PlanBlock {
  modeId: string;
  weeks: number;
  /** Werte dieses Modus, z. B. Anfangs- und Endintensität. Bei eigenen Modi leer. */
  params: NumericParams;
  /** Nur bei eigenen Modi. Kopie, damit spätere Änderungen am Modus den Plan nicht verändern. */
  custom?: { name: string; weeks: WeekValues[] };
  /** Kalendertag, an dem das Ende des Abschnitts erreicht sein soll. Nur bei freien Tagen (F13). */
  targetDate?: string;
}

export interface PlanInput {
  /** Laufen nacheinander ab. Die Planlänge ist die Summe ihrer Wochen. */
  blocks: PlanBlock[];
  bodyweightKg: number;
  exercises: PlanExerciseInput[];
  days: PlanDayInput[];
  /** Werte ändern sich von Training zu Training (F12). Fehlt bei älteren Plänen: dann Woche für Woche. */
  progression?: "training";
}

/** Stand einer Übung bei einem Training, in Wochen gerechnet (F12). */
export interface ExercisePoint {
  /** Stelle im Plan. Bestimmt Intensität und sinkendes Volumen. */
  position: number;
  /** Nur absolvierte Trainings davor. Bestimmt ORM und steigendes Volumen. */
  progress: number;
}

/** Hinweise blockieren nie. Die Texte dazu gehören in die Oberfläche. */
export type Hint =
  | { code: "belowBodyweight"; targetLoadKg: number; bodyLoadKg: number }
  | { code: "raisedToSmallestStep"; targetLoadKg: number; loadKg: number }
  | { code: "aboveOrm"; intensity: number }
  | { code: "targetDateJump"; from: number; to: number }
  | { code: "manySetsPerExercise"; exerciseId: string; sets: number; threshold: number }
  | { code: "manySetsPerMuscle"; muscle: string; sets: number; threshold: number };

/** Ergebnis von F7. Enthält alle Zwischenwerte, damit die App den Rechenweg zeigen kann. */
export interface SetsAndReps {
  exerciseId: string;
  ormKg: number;
  targetVolumeKg: number;
  /** Vorgesehene Intensität vor dem Runden, je nach Modus ausgelost oder fest. 0,75 = 75 %. */
  drawnIntensity: number;
  /** Intensität nach dem Runden des Gewichts. */
  actualIntensity: number;
  /** Systemlast in kg. */
  loadKg: number;
  /** Gewicht, das man auflegt oder anhängt. Ohne Körpergewicht-Faktor gleich loadKg. */
  externalLoadKg: number;
  possibleReps: number;
  workReps: number;
  /** Wiederholungen je Satz. */
  repsPerSet: number[];
  plannedVolumeKg: number;
  hints: Hint[];
}

export interface PlannedExercise extends SetsAndReps {
  /** ORM in Planwoche 0. */
  startOrmKg: number;
  /** Startvolumen, die 100 % für alle Abschnitte. */
  startVolumeKg: number;
  /** Nur bei Steigerung von Training zu Training. */
  point?: ExercisePoint;
}

export interface PlannedSession {
  week: number;
  dayId: string;
  exercises: PlannedExercise[];
  hints: Hint[];
}

/** Parameter eines Planmodus sind immer benannte Zahlen, damit die Einstellungen sie einheitlich anzeigen. */
export type NumericParams = Record<string, number>;

/** Beschreibt einen Parameter für die Einstellungen. */
export interface ParamField<Key extends string = string> {
  key: Key;
  label: string;
  explanation: string;
  formulaId: string;
  unit: string;
  /** Anteile werden in Prozent angezeigt: 0,75 als 75. */
  isPercent: boolean;
}

/** Werte, zu denen die App einen Rechenweg zeigt. */
export type ExplainedValue =
  | "orm"
  | "targetVolume"
  | "actualIntensity"
  | "load"
  | "possibleReps"
  | "workReps"
  | "sets";

/** Formel samt eingesetzten Zahlen. */
export interface Explanation {
  formulaIds: string[];
  steps: string[];
}

/** Zusammengehörige Parameter samt Prüfung und Beschriftung, z. B. eines Planmodus. */
export interface ParamSet<P extends NumericParams> {
  id: string;
  name: string;
  paramsSchema: ZodType<P>;
  defaults: P;
  paramFields: readonly ParamField<Extract<keyof P, string>>[];
}

/** Stelle innerhalb eines Abschnitts. Die erste Woche ist 0, dazwischen gibt es Bruchteile. */
export interface BlockWeek {
  week: number;
  weeks: number;
  /** Trainings der Übung pro Woche. Fehlt, wenn sich die Werte nur wochenweise ändern. */
  perWeek?: number;
}

/** Vorgabe eines Modus für eine Woche. Bei fester Intensität sind beide Grenzen gleich. */
export interface WeekCourse {
  intensityMin: number;
  intensityMax: number;
  /** Volumen als Anteil des Startvolumens, 1 = 100 %. */
  volumeShare: number;
}

/**
 * Ein Planmodus legt nur fest, wie Intensität und Volumen über die Wochen verlaufen.
 * Gewicht, Sätze und Wiederholungen berechnet danach für alle Modi derselbe Code (plan/generatePlan.ts).
 */
export interface PlanMode<P extends NumericParams> extends ParamSet<P> {
  description: string;
  /** Der Seed wirkt nur auf Modi, die auslosen. */
  usesRandomness: boolean;
  /** Hat einen Endwert, der sich bis zu einem Datum erreichen lässt. */
  hasTarget: boolean;
  courseAt(at: BlockWeek, params: P): WeekCourse;
  /** Intensität für eine Übung in einem Training. */
  intensityFor(at: BlockWeek, params: P, rng: Rng): number;
  /** Rechenweg zu den beiden Vorgaben, mit eingesetzten Zahlen. */
  explainCourse(at: BlockWeek, params: P): { intensity: Explanation; volume: Explanation };
}
