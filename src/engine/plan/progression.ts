import { possibleTrainings, stepTowardsTarget } from "../formulas/f13TargetDate";
import { progressPerTraining } from "../formulas/f12Progress";
import { modeOfBlock } from "../modes/blockMode";
import { cleanFloat } from "../numeric";
import type { Rng } from "../rng";
import type { Hint, NumericParams, PlanBlock, PlanInput, PlannedSession } from "../types";
import { BASE_PARAMS } from "./baseParams";
import { blocksOf, locateWeek, scheduledPosition, timesPerWeek, totalWeeks } from "./course";
import { planSession, type PointChoice } from "./generatePlan";

/** Bisheriger Stand einer Übung im Plan, in Wochen (F12). */
export interface ExerciseState {
  /** Stelle des letzten begonnenen oder übersprungenen Trainings. null = noch keines. */
  lastPosition: number | null;
  /** Summe der absolvierten Trainings. */
  progress: number;
}

/** Noch nicht begonnenes Training. Die Reihenfolge der Liste ist die Reihenfolge der Ausführung. */
export interface OpenSession {
  week: number;
  dayId: string;
  input: PlanInput;
  params: NumericParams;
  rng: Rng;
  /** Fester Termin, der schon vorbei ist. Spätere Trainings rechnen nicht damit, dass er stattfand. */
  isMissed: boolean;
}

/**
 * Berechnet alle offenen Trainings aus dem, was bisher wirklich stattfand (F12).
 * Für kommende Trainings gilt die Annahme, dass keines mehr ausfällt.
 */
export function planOpenSessions(
  open: readonly OpenSession[],
  history: ReadonlyMap<string, ExerciseState>,
  options: {
    /** Freie Tage: Es zählt die Reihenfolge der Ausführung, nicht der Kalender. */
    isFree: boolean;
    /** Tage von heute bis zu einem Datum, negativ in der Vergangenheit. */
    daysUntil: (date: string) => number;
  },
): PlannedSession[] {
  const states = new Map(history);
  /** Kommende Trainings je Übung, die schon verplant sind. */
  const upcoming = new Map<string, number>();

  return open.map(({ week, dayId, input, params, rng, isMissed }) => {
    const base = BASE_PARAMS.paramsSchema.parse(params);
    const day = input.days.find(({ id }) => id === dayId);
    if (!day) throw new Error("Dieser Trainingstag fehlt in den Eingaben des Plans");
    const choices = new Map<string, PointChoice>();

    for (const exerciseId of new Set(day.exerciseIds)) {
      const entry = input.exercises.find(({ exercise }) => exercise.id === exerciseId);
      if (!entry) throw new Error(`Übung ${exerciseId} fehlt in der Übungsliste des Plans`);
      const blocks = blocksOf(entry, input);
      const perWeek = timesPerWeek(input, exerciseId);
      const { lastPosition, progress } = states.get(exerciseId) ?? NO_HISTORY;
      const before = upcoming.get(exerciseId) ?? 0;

      const next = options.isFree
        ? nextPosition(blocks, perWeek, lastPosition, (date) =>
            Math.max(0, possibleTrainings(options.daysUntil(date), perWeek) - before),
          )
        : { position: scheduledPosition(input, exerciseId, week, dayId), isEnlarged: false };
      const { position } = next;
      const hints =
        next.isEnlarged && lastPosition !== null
          ? jumpHints(blocks, perWeek, lastPosition, position, base.maxIntensityRise)
          : [];
      choices.set(exerciseId, { point: { position, progress }, hints });

      if (isMissed) continue;
      upcoming.set(exerciseId, before + 1);
      states.set(exerciseId, {
        lastPosition: position,
        progress: cleanFloat(progress + progressPerTraining(perWeek)),
      });
    }
    return planSession(
      input,
      base,
      week,
      day,
      rng,
      (exerciseId) => choices.get(exerciseId) ?? { point: null },
    );
  });
}

const NO_HISTORY: ExerciseState = { lastPosition: null, progress: 0 };

/** Nächste Stelle bei freien Tagen. Ein Zieldatum vergrößert die Schritte, wenn Trainings fehlen. */
function nextPosition(
  blocks: readonly PlanBlock[],
  perWeek: number,
  last: number | null,
  possibleUntil: (date: string) => number,
): { position: number; isEnlarged: boolean } {
  const step = 1 / perWeek;
  // Nach dem letzten Training des Plans bleiben die Endwerte stehen.
  const end = totalWeeks(blocks) - step;
  const normal = Math.min(end, last === null ? 0 : cleanFloat(last + step));
  const { block, at } = locateWeek(blocks, Math.max(0, normal), perWeek);
  if (block.targetDate === undefined) return { position: Math.max(0, normal), isEnlarged: false };

  const possible = possibleUntil(block.targetDate);
  const blockStart = normal - at.week;
  const blockEnd = blockStart + block.weeks - step;
  const isFirst = last === null || last < cleanFloat(blockStart);
  // Der Abschnitt beginnt mit seinem Anfangswert, solange danach noch ein Training möglich ist.
  if (isFirst && possible !== 1) return { position: Math.max(0, normal), isEnlarged: false };
  const position = stepTowardsTarget(cleanFloat(normal - step), blockEnd, step, possible);
  const reached = Math.max(0, Math.min(cleanFloat(blockEnd), position));
  return { position: reached, isEnlarged: reached > cleanFloat(normal) };
}

/** Hinweis, wenn die Intensität durch das Zieldatum auf einmal stark steigt. Ändert nichts am Plan. */
function jumpHints(
  blocks: readonly PlanBlock[],
  perWeek: number,
  from: number,
  to: number,
  threshold: number,
): Hint[] {
  const intensityAt = (position: number) => {
    const { block, at } = locateWeek(blocks, position, perWeek);
    return modeOfBlock(block).courseAt(at).intensityMax;
  };
  const before = intensityAt(from);
  const after = intensityAt(to);
  return cleanFloat(after - before) > threshold
    ? [{ code: "targetDateJump", from: before, to: after }]
    : [];
}
