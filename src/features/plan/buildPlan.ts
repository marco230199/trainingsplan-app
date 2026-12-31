import { daysAfterStart, isIsoDate, sessionDate } from "../../data/dates";
import { freeOrder, occurrencesOf, type DayOccurrence } from "../../data/planDays";
import type {
  DatedSession,
  Draft,
  ExerciseRecord,
  PlanDay,
  PlanRecord,
  PlanRevision,
} from "../../data/schema";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { totalWeeks } from "../../engine/plan/course";
import { generatePlan } from "../../engine/plan/generatePlan";
import { createRng } from "../../engine/rng";
import type { EngineExercise, PlanBlock, StartVolume } from "../../engine/types";
import { ENGINE_VERSION } from "../../engine/version";
import { checkParams } from "../settings/checkParams";
import { courseProblems, toPlanBlocks, weeksOf, type BlockDraft } from "./blockDraft";
import { shiftProblems, withShifts, type ShiftDrafts } from "./dayShiftDraft";

export interface VolumeChoice {
  kind: StartVolume["kind"];
  /** Bleibt beim Umschalten auf "berechnet" erhalten. */
  manualKg: number | null;
}

/** Eingaben beim Erstellen. null = Feld leer oder keine Zahl. */
export interface PlanDraft {
  name: string;
  startDate: string;
  /** "free" = freie Tage ohne feste Termine. */
  schedule: "fixed" | "free";
  /** Neue Pläne ändern sich von Training zu Training, ältere behalten ihre Wochenschritte. */
  progression: "training" | "week";
  blocks: BlockDraft[];
  /** Übungen mit eigenem Verlauf. Alle anderen folgen dem Plan. */
  exerciseBlocks: Record<string, BlockDraft[]>;
  days: PlanDay[];
  /** Schwere und leichte Tage. null = alle Tage gleich. */
  dayShifts: ShiftDrafts | null;
  volumes: Record<string, VolumeChoice>;
  /** Werte für den ganzen Plan. */
  params: Record<string, number | null>;
  seed: string;
}

/** Daten aus der App, die in die Berechnung einfließen. */
export interface PlanContext {
  exercises: ExerciseRecord[];
  /** ORM zu Planbeginn (Woche 0) je Übung. */
  ormByExercise: Map<string, number>;
  bodyweightKg: number | null;
}

export interface DraftProblems {
  schedule: string[];
  course: string[];
  exercises: string[];
  params: string[];
}

export const AUTOMATIC_VOLUME: VolumeChoice = { kind: "calculated", manualKg: null };

/** Alle im Plan verwendeten Übungen, jede einmal, in der Reihenfolge der Übungsliste. */
export function usedExercises(draft: PlanDraft, exercises: ExerciseRecord[]): ExerciseRecord[] {
  const ids = new Set(draft.days.flatMap((day) => day.exerciseIds));
  return exercises.filter((exercise) => ids.has(exercise.id));
}

/** Mit festen Wochentagen steht das Ende schon fest, dann gilt kein Zieldatum. */
function withoutUnusedTargets(draft: PlanDraft): PlanDraft {
  if (draft.schedule === "free") return draft;
  const strip = (blocks: BlockDraft[]) => blocks.map((block) => ({ ...block, targetDate: null }));
  return {
    ...draft,
    blocks: strip(draft.blocks),
    exerciseBlocks: Object.fromEntries(
      Object.entries(draft.exerciseBlocks).map(([id, blocks]) => [id, strip(blocks)]),
    ),
  };
}

export function findProblems(rawDraft: PlanDraft, context: PlanContext): DraftProblems {
  const draft = withoutUnusedTargets(rawDraft);
  const isFree = draft.schedule === "free";
  const problems: DraftProblems = { schedule: [], course: [], exercises: [], params: [] };

  if (!isFree && !isIsoDate(draft.startDate)) problems.schedule.push("Gib ein Startdatum an.");
  problems.course = [...courseProblems(draft.blocks), ...startsBefore(draft, draft.blocks)];
  if (draft.days.length === 0) problems.schedule.push("Füge mindestens einen Trainingstag hinzu.");
  for (const day of draft.days) {
    if (day.exerciseIds.length === 0) {
      problems.schedule.push(`${day.name || "Ein Trainingstag"} hat noch keine Übung.`);
    }
    if (day.weekdays.length === 0) {
      problems.schedule.push(`${day.name || "Ein Trainingstag"} hat noch keinen ${isFree ? "Eintrag, wie oft er stattfindet" : "Wochentag"}.`);
    }
  }

  const used = usedExercises(draft, context.exercises);
  for (const exercise of used) {
    problems.course.push(...ownCourseProblems(exercise.name, draft, exercise.id));
    if (!context.ormByExercise.has(exercise.id)) {
      problems.exercises.push(`Für ${exercise.name} fehlt das ORM.`);
    }
    const volume = draft.volumes[exercise.id] ?? AUTOMATIC_VOLUME;
    if (volume.kind === "manual" && (volume.manualKg === null || volume.manualKg <= 0)) {
      problems.exercises.push(`Gib für ${exercise.name} ein Startvolumen über 0 kg ein.`);
    }
  }
  problems.course.push(...shiftProblems(draft.days, draft.dayShifts, validCourses(draft, used), isFree));
  if (context.bodyweightKg === null && used.some((exercise) => exercise.bodyweightFactor > 0)) {
    problems.exercises.push("Gib dein Körpergewicht an. Mindestens eine Übung rechnet damit.");
  }

  problems.params = checkParams(BASE_PARAMS, draft.params).map(({ message }) => message);
  return problems;
}

function startsBefore(draft: PlanDraft, blocks: readonly BlockDraft[]): string[] {
  return blocks.some(({ targetDate }) => targetDate && targetDate < draft.startDate)
    ? ["Das Zieldatum liegt vor dem Beginn des Plans."]
    : [];
}

/** Verlauf des Plans und eigene Verläufe, soweit sie schon vollständig sind. */
function validCourses(draft: PlanDraft, used: ExerciseRecord[]): PlanBlock[][] {
  const own = used.flatMap(({ id }) => {
    const blocks = draft.exerciseBlocks[id];
    return blocks ? [blocks] : [];
  });
  return [draft.blocks, ...own].flatMap((blocks) => {
    const checked = toPlanBlocks(blocks);
    return checked ? [checked] : [];
  });
}

function ownCourseProblems(name: string, draft: PlanDraft, exerciseId: string): string[] {
  const own = draft.exerciseBlocks[exerciseId];
  if (!own) return [];
  const problems = [...courseProblems(own), ...startsBefore(draft, own)];
  if (problems.length === 0 && weeksOf(own) !== weeksOf(draft.blocks)) {
    problems.push(
      `Der eigene Verlauf dauert ${weeksOf(own)} Wochen, der Plan ${weeksOf(draft.blocks)}. Beide müssen gleich lang sein.`,
    );
  }
  return problems.map((problem) => `${name}: ${problem}`);
}

export interface BuiltPlan {
  /** Enthält genau eine Fassung: die soeben berechnete. */
  plan: Draft<PlanRecord>;
  revision: PlanRevision;
  sessions: DatedSession[];
}

/** Berechnet den Plan. Nur aufrufen, wenn findProblems nichts meldet. */
export function buildPlan(rawDraft: PlanDraft, context: PlanContext): BuiltPlan {
  const draft = withoutUnusedTargets(rawDraft);
  const isFree = draft.schedule === "free";
  const params = BASE_PARAMS.paramsSchema.parse(draft.params);
  const blocks = toPlanBlocks(draft.blocks);
  if (!blocks) throw new Error("Der Verlauf des Plans ist unvollständig");
  // Ein Trainingstag mit mehreren Wochentagen ergibt mehrere Termine mit eigener Auslosung.
  const days = withShifts(draft.days, draft.dayShifts);
  const occurrences = isFree ? freeOrder(days) : byWeekday(days, draft.startDate);

  const input: PlanRevision["input"] = {
    blocks,
    ...(draft.progression === "training" ? { progression: "training" } : {}),
    bodyweightKg: context.bodyweightKg ?? 0,
    days: occurrences.map(({ id, exerciseIds, shift }) => ({
      id,
      exerciseIds,
      ...(shift ? { shift } : {}),
    })),
    exercises: usedExercises(draft, context.exercises).map((exercise) => {
      const startOrmKg = context.ormByExercise.get(exercise.id);
      if (startOrmKg === undefined) throw new Error(`ORM fehlt: ${exercise.name}`);
      const own = toPlanBlocks(draft.exerciseBlocks[exercise.id] ?? []);
      return {
        exercise: toEngineExercise(exercise),
        startOrmKg,
        startVolume: toStartVolume(draft.volumes[exercise.id] ?? AUTOMATIC_VOLUME),
        ...(exercise.yearlyOrmGain === null ? {} : { yearlyOrmGain: exercise.yearlyOrmGain }),
        ...(own ? { blocks: own } : {}),
      };
    }),
  };

  const weekdayByDay = new Map(occurrences.map(({ id, weekday }) => [id, weekday]));
  const revision: PlanRevision = {
    createdAt: new Date().toISOString(),
    params,
    seed: draft.seed,
    engineVersion: ENGINE_VERSION,
    ...(isFree ? { schedule: "free" } : {}),
    days,
    input,
  };
  return {
    plan: {
      name: draft.name.trim() || "Trainingsplan",
      startDate: draft.startDate,
      weeks: totalWeeks(blocks),
      revisions: [revision],
    },
    revision,
    sessions: generatePlan(input, params, createRng(draft.seed)).map((session) => ({
      ...session,
      date: isFree
        ? null
        : sessionDate(draft.startDate, session.week, weekdayByDay.get(session.dayId) ?? 0),
    })),
  };
}

function byWeekday(days: PlanDay[], startDate: string): DayOccurrence[] {
  return days
    .flatMap(occurrencesOf)
    .sort((a, b) => daysAfterStart(startDate, a.weekday) - daysAfterStart(startDate, b.weekday));
}

function toStartVolume({ kind, manualKg }: VolumeChoice): StartVolume {
  return kind === "manual" && manualKg !== null
    ? { kind: "manual", volumeKg: manualKg }
    : { kind: "calculated" };
}

/** Kopiert nur die Felder, die der Rechenkern braucht. */
export function toEngineExercise(exercise: ExerciseRecord): EngineExercise {
  return {
    id: exercise.id,
    curveId: exercise.curveId,
    weightStepKg: exercise.weightStepKg,
    bodyweightFactor: exercise.bodyweightFactor,
    muscleShares: exercise.muscleShares,
  };
}
