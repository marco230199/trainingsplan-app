import { planWeekOf, type IsoDate } from "../../data/dates";
import {
  latestRevision,
  type ExerciseRecord,
  type OrmEntryRecord,
  type PlanRecord,
} from "../../data/schema";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { startOrmFromWeek } from "../../engine/plan/generatePlan";
import type { OrmUpdate } from "./ExercisesStep";

/** Kleinere Abweichungen sind nur Rundung und keine Rückfrage wert. */
const NOTICEABLE_DIFFERENCE_KG = 0.05;

/**
 * ORM zu Planbeginn beim Ändern eines laufenden Plans.
 * Bereits geplante Übungen behalten ihr ORM, außer der Nutzer wählt den neuesten Eintrag.
 * Ein Eintrag aus Planwoche 5 wird so zurückgerechnet, dass die Prognose in Woche 5 genau ihn ergibt.
 */
export function ormsForEditing(
  plan: PlanRecord,
  exercises: ExerciseRecord[],
  latestOrms: Map<string, OrmEntryRecord>,
  draftParams: Record<string, number | null>,
  useLatest: string[],
  /** Fortschritt einer Übung an einem Tag, in Wochen. Ältere Pläne zählen Kalenderwochen. */
  weekOf: (exerciseId: string, date: IsoDate) => number = (_exerciseId, date) =>
    planWeekOf(plan.startDate, date),
): { startOrms: Map<string, number>; updates: Map<string, OrmUpdate> } {
  const revision = latestRevision(plan);
  const checked = BASE_PARAMS.paramsSchema.safeParse(draftParams);
  const params = checked.success ? checked.data : BASE_PARAMS.paramsSchema.parse(revision.params);

  const startOrms = new Map<string, number>();
  const updates = new Map<string, OrmUpdate>();
  for (const exercise of exercises) {
    const previousKg = revision.input.exercises.find(
      (entry) => entry.exercise.id === exercise.id,
    )?.startOrmKg;
    const entry = latestOrms.get(exercise.id);
    if (!entry) {
      if (previousKg !== undefined) startOrms.set(exercise.id, previousKg);
      continue;
    }

    const week = weekOf(exercise.id, entry.date);
    const latestKg = startOrmFromWeek(entry.ormKg, week, exercise.yearlyOrmGain, params);
    if (previousKg === undefined) {
      startOrms.set(exercise.id, latestKg);
      continue;
    }
    const isUsed = useLatest.includes(exercise.id);
    startOrms.set(exercise.id, isUsed ? latestKg : previousKg);
    const forecastKg = (entry.ormKg * previousKg) / latestKg;
    if (Math.abs(forecastKg - entry.ormKg) > NOTICEABLE_DIFFERENCE_KG) {
      updates.set(exercise.id, { forecastKg, entry, isUsed });
    }
  }
  return { startOrms, updates };
}
