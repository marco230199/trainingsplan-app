import { addDays, weekdayOf, type IsoDate } from "../../data/dates";
import type {
  ExerciseRecord,
  Feeling,
  LoggedSessionRecord,
  LoggedSetRecord,
  OrmEntryRecord,
  PlannedSessionRecord,
} from "../../data/schema";
import { summarizePerformed, type PerformedSummary } from "../../engine/performed";
import type { PlannedExercise } from "../../engine/types";

export interface AnalyticsData {
  planned: PlannedSessionRecord[];
  /** Nur beendete Trainings, sonst zählt ein halbes Training wie ein ganzes. */
  finished: LoggedSessionRecord[];
  sets: LoggedSetRecord[];
  orms: OrmEntryRecord[];
}

/** Ein Training einer Übung: geplant, ausgeführt oder beides. */
export interface TrainingPoint {
  date: IsoDate;
  planned: PlannedExercise | null;
  performed: PerformedSummary | null;
}

/** Erledigte Arbeitssätze mit vollständigen Angaben. */
export function summarizeSets(sets: LoggedSetRecord[]): PerformedSummary {
  return summarizePerformed(
    sets.flatMap(({ status, isWarmup, loadKg, reps, ormKg }) =>
      status === "done" && !isWarmup && loadKg !== null && reps !== null
        ? [{ loadKg, reps, ormKg }]
        : [],
    ),
  );
}

/** Soll und Ist je Training. Absolvierte Trainings stehen am Tag, an dem sie stattfanden. */
export function trainingPoints(data: AnalyticsData, exerciseId: string): TrainingPoint[] {
  const plannedOf = (session: PlannedSessionRecord | undefined) =>
    session?.exercises.find((exercise) => exercise.exerciseId === exerciseId) ?? null;
  const finishedPlanIds = new Set(data.finished.map((session) => session.plannedSessionId));

  const done = data.finished
    .filter((session) => session.exerciseIds.includes(exerciseId))
    .map((session): TrainingPoint => {
      const sets = data.sets.filter(
        (set) => set.loggedSessionId === session.id && set.exerciseId === exerciseId,
      );
      return {
        date: session.date,
        planned: plannedOf(data.planned.find(({ id }) => id === session.plannedSessionId)),
        performed: summarizeSets(sets),
      };
    });
  const open = data.planned
    .filter((session) => !finishedPlanIds.has(session.id))
    .flatMap((session): TrainingPoint[] => {
      const planned = plannedOf(session);
      // Freie Tage haben vor dem Training kein Datum und fehlen deshalb im Zeitverlauf.
      return planned && session.date !== null
        ? [{ date: session.date, planned, performed: null }]
        : [];
    });

  return [...done, ...open].sort((a, b) => a.date.localeCompare(b.date));
}

/** Bewertungen einer Übung aus beendeten Trainings, neueste zuerst. */
export function feelingsOf(
  data: AnalyticsData,
  exerciseId: string,
): { sessionId: string; date: IsoDate; feeling: Feeling }[] {
  return data.finished
    .flatMap(({ id, date, feedback = [] }) =>
      feedback
        .filter((entry) => entry.exerciseId === exerciseId)
        .map(({ feeling }) => ({ sessionId: id, date, feeling })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Übungen, zu denen es etwas anzuzeigen gibt. */
export function exercisesWithData(
  data: AnalyticsData,
  exercises: ExerciseRecord[],
): ExerciseRecord[] {
  const ids = new Set([
    ...data.planned.flatMap((session) => session.exercises.map((entry) => entry.exerciseId)),
    ...data.finished.flatMap((session) => session.exerciseIds),
  ]);
  return exercises.filter((exercise) => ids.has(exercise.id));
}

export function mondayOf(date: IsoDate): IsoDate {
  return addDays(date, -weekdayOf(date));
}

export interface MuscleSets {
  muscle: string;
  planned: number;
  performed: number;
}

/**
 * Sätze je Muskelgruppe in der Kalenderwoche ab weekStart (Montag).
 * Zählweise wie F8: direkte Sätze 1, indirekte 0,5. Es gilt die aktuelle Zuordnung der Übungen.
 */
export function muscleSetsInWeek(
  data: AnalyticsData,
  exercises: ExerciseRecord[],
  weekStart: IsoDate,
): MuscleSets[] {
  const isInWeek = ({ date }: { date: IsoDate | null }) =>
    date !== null && mondayOf(date) === weekStart;
  const totals = new Map<string, MuscleSets>();
  const add = (exerciseId: string, key: "planned" | "performed", sets: number) => {
    const exercise = exercises.find(({ id }) => id === exerciseId);
    for (const [muscle, share] of Object.entries(exercise?.muscleShares ?? {})) {
      const entry = totals.get(muscle) ?? { muscle, planned: 0, performed: 0 };
      entry[key] += sets * share;
      totals.set(muscle, entry);
    }
  };

  for (const session of data.planned.filter(isInWeek)) {
    for (const exercise of session.exercises) {
      add(exercise.exerciseId, "planned", exercise.repsPerSet.length);
    }
  }
  for (const session of data.finished.filter(isInWeek)) {
    for (const exerciseId of session.exerciseIds) {
      const sets = data.sets.filter(
        (set) => set.loggedSessionId === session.id && set.exerciseId === exerciseId,
      );
      add(exerciseId, "performed", summarizeSets(sets).sets);
    }
  }
  return [...totals.values()].sort(
    (a, b) =>
      b.planned + b.performed - (a.planned + a.performed) || a.muscle.localeCompare(b.muscle, "de"),
  );
}
