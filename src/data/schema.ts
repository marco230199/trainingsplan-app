import type {
  DayShift,
  EngineExercise,
  NumericParams,
  PlanInput,
  PlannedSession,
  WeekValues,
} from "../engine/types";
import type { IsoDate } from "./dates";

/** Felder, die jeder Datensatz hat. Zeitpunkte als ISO-Text. */
export interface BaseRecord {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

/** Datensatz vor dem Speichern. Die Basisfelder ergänzt das Repository. */
export type Draft<T extends BaseRecord> = Omit<T, keyof BaseRecord>;

export interface BodyweightEntry {
  date: IsoDate;
  kg: number;
}

export interface UserRecord extends BaseRecord {
  name: string;
  /** Verlauf, ältester Eintrag zuerst. */
  bodyweights: BodyweightEntry[];
}

export interface ExerciseRecord extends BaseRecord, EngineExercise {
  name: string;
  /** Einseitig: ORM, Gewicht, Wiederholungen und Volumen gelten pro Seite. */
  unilateral: boolean;
  /** Eigener ORM-Zuwachs (g in F3). null = Wert des Planmodus. */
  yearlyOrmGain: number | null;
  /** Ausgeblendete Übungen bleiben gespeichert, damit alte Pläne lesbar sind. */
  archived: boolean;
  sortOrder: number;
}

export type OrmOrigin = "tested" | "estimated";

export interface OrmEntryRecord extends BaseRecord {
  exerciseId: string;
  /** Systemlast in kg, also inklusive angerechnetem Körpergewicht. */
  ormKg: number;
  date: IsoDate;
  origin: OrmOrigin;
  /** Angerechnetes Körpergewicht bei diesem Eintrag, sonst 0. */
  bodyLoadKg: number;
}

/** Eigener Modus. Pläne übernehmen eine Kopie, Änderungen hier wirken nur auf neue Abschnitte. */
export interface CustomModeRecord extends BaseRecord {
  name: string;
  /** Eine Zeile pro Woche, mindestens eine. */
  weeks: WeekValues[];
}

export interface PlanDay {
  id: string;
  name: string;
  /**
   * 0 = Montag bis 6 = Sonntag. Mehrere Einträge: Der Tag findet mehrmals pro Woche statt.
   * Bei freien Tagen zählt nur, wie viele es sind.
   */
  weekdays: number[];
  exerciseIds: string[];
  /** Schwere und leichte Tage. Wochentage ohne Abweichung fehlen. */
  shifts?: (DayShift & { weekday: number })[];
}

/**
 * Eine Fassung des Plans mit allen Eingaben zum Zeitpunkt der Berechnung.
 * Jede Planänderung ergänzt eine Fassung. So stimmt der Rechenweg alter Trainings weiterhin.
 */
export interface PlanRevision {
  createdAt: string;
  /** Werte für den ganzen Plan. Die Werte der Modi stehen in input.blocks. */
  params: NumericParams;
  seed: string;
  engineVersion: string;
  days: PlanDay[];
  /** Freie Tage ohne feste Termine. Fehlt = feste Wochentage. */
  schedule?: "free";
  /** Spätere Änderungen an Übungen wirken nicht zurück. */
  input: PlanInput;
}

export interface PlanRecord extends BaseRecord {
  name: string;
  startDate: IsoDate;
  /** Summe der Wochen aller Abschnitte der neuesten Fassung. */
  weeks: number;
  /** Älteste zuerst, mindestens eine. */
  revisions: PlanRevision[];
}

/** Berechnetes Training mit Datum, bevor es zu einem gespeicherten Plan gehört. */
export interface DatedSession extends PlannedSession {
  /** null = freier Tag, der noch nicht stattgefunden hat. */
  date: IsoDate | null;
}

export interface PlannedSessionRecord extends BaseRecord, DatedSession {
  planId: string;
  /** Position in PlanRecord.revisions. */
  revision: number;
  /** Nur bei freien Tagen: Der Nutzer lässt dieses Training aus. */
  skipped?: true;
}

/** Wie sich eine ganze Übung angefühlt hat: gelb, grün oder rot. */
export type Feeling = "easy" | "right" | "hard";

export interface ExerciseFeedback {
  exerciseId: string;
  feeling: Feeling;
  /** Sätze, die erst durch die Bewertung als erledigt gelten. Nur sie werden beim Zurücknehmen wieder geöffnet. */
  completedSetIds: string[];
}

export interface LoggedSessionRecord extends BaseRecord {
  name: string;
  date: IsoDate;
  /** null = freies Training. */
  plannedSessionId: string | null;
  /** Reihenfolge der Übungen. Jede kommt höchstens einmal vor. */
  exerciseIds: string[];
  /** null = läuft noch. */
  finishedAt: string | null;
  /** Bewertungen aus dem einfachen Tracking, höchstens eine je Übung. Fehlt, solange es keine gab. */
  feedback?: ExerciseFeedback[];
}

export type SetStatus = "open" | "done" | "skipped";

export interface LoggedSetRecord extends BaseRecord {
  loggedSessionId: string;
  exerciseId: string;
  /** Reihenfolge innerhalb der Übung. Aufwärmsätze können negative Werte haben. */
  order: number;
  status: SetStatus;
  isWarmup: boolean;
  /** Stammt aus dem Plan. Solche Sätze lassen sich auslassen, aber nicht löschen. */
  isPlanned: boolean;
  /** Aufgelegtes oder angehängtes Gewicht. null = noch nicht eingetragen. */
  externalLoadKg: number | null;
  /** Angerechnetes Körpergewicht an diesem Tag, sonst 0. */
  bodyLoadKg: number;
  /** Systemlast: externalLoadKg + bodyLoadKg. */
  loadKg: number | null;
  reps: number | null;
  rir: number | null;
  /** Für diesen Tag gültiges ORM (Systemlast). null = unbekannt. */
  ormKg: number | null;
}

export interface SettingsRecord extends BaseRecord {
  /** Nur geänderte Parameter: "base" für jeden Plan, sonst je Planmodus. Alles andere folgt dem Standard. */
  paramOverrides: Record<string, NumericParams>;
  /** F9: Ab mehr Wiederholungen gilt die ORM-Schätzung als ungenauer. */
  estimateAccurateUpToReps: number;
  disclaimerSeen: boolean;
  /** Zeitpunkt des letzten JSON-Exports. */
  lastBackupAt: string | null;
  backupReminderDays: number;
  /** Zuletzt gewählte Ansicht beim Training. Fehlt = einfaches Tracking. */
  preciseTracking?: boolean;
}

export const DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS = 10;
export const DEFAULT_BACKUP_REMINDER_DAYS = 14;

/** Die aktuelle Fassung eines Plans. */
export function latestRevision(plan: Pick<PlanRecord, "revisions">): PlanRevision {
  const revision = plan.revisions.at(-1);
  if (!revision) throw new Error("Plan ohne Fassung");
  return revision;
}
