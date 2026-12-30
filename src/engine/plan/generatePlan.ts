import { createForecastOrmModel } from "../formulas/f3OrmForecast";
import { startVolume } from "../formulas/f4StartVolume";
import { planSetsAndReps } from "../formulas/f7SetsAndReps";
import { sessionHints } from "../formulas/f8Hints";
import { shiftedIntensity, shiftedVolume } from "../formulas/f11DayShift";
import { modeOfBlock } from "../modes/blockMode";
import type { Rng } from "../rng";
import type {
  NumericParams,
  OrmModel,
  PlanDayInput,
  PlanExerciseInput,
  PlanInput,
  PlannedExercise,
  PlannedSession,
} from "../types";
import { BASE_PARAMS, type BaseParams } from "./baseParams";
import { blocksOf, locateWeek, totalWeeks } from "./course";

/**
 * Berechnet alle Trainings eines Plans. Die Abschnitte liefern Intensität und Volumen je Woche,
 * alles Weitere ist für jeden Modus gleich. Das ORM läuft über alle Abschnitte weiter.
 */
export function generatePlan(input: PlanInput, params: NumericParams, rng: Rng): PlannedSession[] {
  const base = BASE_PARAMS.paramsSchema.parse(params);
  return Array.from({ length: totalWeeks(input.blocks) }, (_, week) =>
    input.days.map((day) =>
      planSession(input, base, week, day, rng.derive(`week:${week}/day:${day.id}`)),
    ),
  ).flat();
}

function planSession(
  input: PlanInput,
  params: BaseParams,
  week: number,
  day: PlanDayInput,
  dayRng: Rng,
): PlannedSession {
  const timesSeen = new Map<string, number>();
  const planned = day.exerciseIds.map((exerciseId) => {
    const entry = input.exercises.find((candidate) => candidate.exercise.id === exerciseId);
    if (!entry) throw new Error(`Übung ${exerciseId} fehlt in der Übungsliste des Plans`);

    // Steht eine Übung zweimal im selben Training, wird für jedes Vorkommen eigens gelost.
    const occurrence = timesSeen.get(exerciseId) ?? 0;
    timesSeen.set(exerciseId, occurrence + 1);

    const exerciseRng = dayRng.derive(`exercise:${exerciseId}/${occurrence}`);
    return { entry, result: planExercise(entry, input, params, week, day, exerciseRng) };
  });

  return {
    week,
    dayId: day.id,
    exercises: planned.map(({ result }) => result),
    hints: sessionHints(
      planned.map(({ entry, result }) => ({
        exercise: entry.exercise,
        sets: result.repsPerSet.length,
      })),
      params,
    ),
  };
}

function planExercise(
  entry: PlanExerciseInput,
  input: PlanInput,
  params: BaseParams,
  week: number,
  day: PlanDayInput,
  rng: Rng,
): PlannedExercise {
  const { block, at } = locateWeek(blocksOf(entry, input), week);
  const mode = modeOfBlock(block);
  const startVolumeKg = startVolumeFor(entry, params);
  const setsAndReps = planSetsAndReps({
    exercise: entry.exercise,
    ormKg: ormModelFor(entry.yearlyOrmGain, params).predict(entry.startOrmKg, week),
    targetVolumeKg: shiftedVolume(startVolumeKg * mode.courseAt(at).volumeShare, day.shift),
    intensity: shiftedIntensity(mode.intensityFor(at, rng), day.shift),
    bodyweightKg: input.bodyweightKg,
    minSets: params.minSets,
    repsInReserve: params.repsInReserve,
  });
  return { ...setsAndReps, startOrmKg: entry.startOrmKg, startVolumeKg };
}

function ormModelFor(yearlyOrmGain: number | undefined, params: BaseParams): OrmModel {
  return createForecastOrmModel({
    yearlyGain: yearlyOrmGain ?? params.yearlyOrmGain,
    flatteningWeeks: params.ormFlatteningWeeks,
  });
}

/** Berechneter oder manuell eingegebener Startwert. */
function startVolumeFor(entry: PlanExerciseInput, params: BaseParams): number {
  if (entry.startVolume.kind === "manual") return entry.startVolume.volumeKg;
  return calculateStartVolume(entry, params);
}

/** F4, auch als Vergleichswert, wenn der Nutzer einen eigenen Startwert eingibt. */
export function calculateStartVolume(
  entry: Pick<PlanExerciseInput, "exercise" | "startOrmKg">,
  params: BaseParams,
): number {
  return startVolume({
    curveId: entry.exercise.curveId,
    startOrmKg: entry.startOrmKg,
    startSets: params.startSets,
    referenceIntensity: params.referenceIntensity,
    repsInReserve: params.repsInReserve,
  });
}

/**
 * ORM zu Planbeginn, bei dem die Prognose in der angegebenen Woche genau ormKg ergibt.
 * Damit lässt sich ein später eingetragenes ORM in einen laufenden Plan übernehmen.
 */
export function startOrmFromWeek(
  ormKg: number,
  week: number,
  yearlyOrmGain: number | null,
  params: BaseParams,
): number {
  // Die Prognose F3 ist ein Vielfaches des Startwerts, also genügt Teilen durch den Zuwachsfaktor.
  return ormKg / ormModelFor(yearlyOrmGain ?? undefined, params).predict(1, week);
}
