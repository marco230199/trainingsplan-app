import { modeOfBlock } from "../modes/blockMode";
import { plannedPosition } from "../formulas/f12Progress";
import { cleanFloat, floorTolerant } from "../numeric";
import type { BlockWeek, ExercisePoint, PlanBlock, PlanExerciseInput, PlanInput, WeekCourse } from "../types";

/** Planlänge: die Wochen aller Abschnitte zusammen. */
export function totalWeeks(blocks: readonly Pick<PlanBlock, "weeks">[]): number {
  return blocks.reduce((sum, block) => sum + block.weeks, 0);
}

/** Abschnitte einer Übung: ihr eigener Verlauf oder der des Plans. */
export function blocksOf(
  entry: Pick<PlanExerciseInput, "blocks">,
  input: Pick<PlanInput, "blocks">,
): PlanBlock[] {
  return entry.blocks ?? input.blocks;
}

export interface LocatedWeek {
  block: PlanBlock;
  blockIndex: number;
  at: BlockWeek;
}

/**
 * Findet zu einer Stelle im Plan den Abschnitt und die Woche darin.
 * Mit perWeek sind Bruchteile von Wochen möglich, weil sich die Werte mit jedem Training ändern.
 */
export function locateWeek(
  blocks: readonly PlanBlock[],
  planWeek: number,
  perWeek?: number,
): LocatedWeek {
  let firstWeek = 0;
  for (const [blockIndex, block] of blocks.entries()) {
    const week = Math.max(0, cleanFloat(planWeek - firstWeek));
    if (week < block.weeks) {
      const at = { week, weeks: block.weeks, ...(perWeek === undefined ? {} : { perWeek }) };
      return { block, blockIndex, at };
    }
    firstWeek += block.weeks;
  }
  throw new Error(`Planwoche ${planWeek} liegt hinter dem letzten Abschnitt`);
}

/** So oft pro Woche kommt eine Übung im Plan vor. Zweimal im selben Training zählt einmal. */
export function timesPerWeek(input: Pick<PlanInput, "days">, exerciseId: string): number {
  return input.days.filter((day) => day.exerciseIds.includes(exerciseId)).length;
}

/** Stelle eines Trainings nach Plan: Woche plus Anteil für die Trainings davor in dieser Woche. */
export function scheduledPosition(
  input: Pick<PlanInput, "days">,
  exerciseId: string,
  week: number,
  dayId: string,
): number {
  const days = input.days.filter((day) => day.exerciseIds.includes(exerciseId));
  const index = Math.max(0, days.findIndex((day) => day.id === dayId));
  return plannedPosition(week, index, Math.max(1, days.length));
}

export interface LocatedVolume {
  located: LocatedWeek;
  share: number;
  /** Wahr, wenn das Volumen wegen ausgefallener Trainings noch nicht so weit ist wie der Plan. */
  isHeld: boolean;
}

/**
 * Volumen an einer Stelle des Plans. Sinkendes Volumen folgt dem Plan. Steigendes Volumen wartet auf
 * absolvierte Trainings: Liegt der Fortschritt zurück, gilt der kleinere der beiden Werte.
 */
export function volumeAt(
  blocks: readonly PlanBlock[],
  { position, progress }: ExercisePoint,
  perWeek?: number,
): LocatedVolume {
  const shareOf = ({ block, at }: LocatedWeek) => modeOfBlock(block).courseAt(at).volumeShare;
  const planned = locateWeek(blocks, position, perWeek);
  const share = shareOf(planned);
  if (progress < position) {
    const reached = locateWeek(blocks, progress, perWeek);
    const reachedShare = shareOf(reached);
    if (reachedShare < share) return { located: reached, share: reachedShare, isHeld: true };
  }
  return { located: planned, share, isHeld: false };
}

export interface PlanWeekCourse extends WeekCourse {
  /** Beginnt bei 0. Mit Trainings pro Woche gibt es auch Bruchteile. */
  week: number;
  blockIndex: number;
}

/** Intensität und Volumen für jede Woche des Plans, mit perWeek für jedes Training einer Übung. */
export function planCourse(blocks: readonly PlanBlock[], perWeek?: number): PlanWeekCourse[] {
  const steps = perWeek ?? 1;
  return Array.from({ length: totalWeeks(blocks) * steps }, (_, index) => {
    const week = plannedPosition(floorTolerant(index / steps), index % steps, steps);
    const { block, blockIndex, at } = locateWeek(blocks, week, perWeek);
    return { week, blockIndex, ...modeOfBlock(block).courseAt(at) };
  });
}

/** Großer Anstieg gegenüber den Wochen davor (F8). */
export interface CourseRise {
  kind: "intensity" | "volume";
  /** Planwoche mit dem Anstieg, die erste ist 0. */
  week: number;
  from: number;
  to: number;
}

export interface RiseThresholds {
  maxIntensityRise: number;
  maxVolumeRise: number;
  /** So viele Wochen davor zählen. Ab 2 löst die Rückkehr nach einer leichten Woche keinen Hinweis aus. */
  riseComparisonWeeks: number;
}

/** Nur Hinweise. Verglichen wird mit dem höchsten Wert der Wochen davor, ein Rückgang zählt nicht. */
export function largeRises(
  course: readonly PlanWeekCourse[],
  { maxIntensityRise, maxVolumeRise, riseComparisonWeeks }: RiseThresholds,
): CourseRise[] {
  return course.flatMap((current, index) => {
    const before = course.slice(Math.max(0, index - riseComparisonWeeks), index);
    if (before.length === 0) return [];
    const { week } = current;
    const intensity = {
      from: Math.max(...before.map((entry) => entry.intensityMax)),
      to: current.intensityMax,
    };
    const volume = {
      from: Math.max(...before.map((entry) => entry.volumeShare)),
      to: current.volumeShare,
    };
    const rises: CourseRise[] = [];
    if (cleanFloat(intensity.to - intensity.from) > maxIntensityRise) {
      rises.push({ kind: "intensity", week, ...intensity });
    }
    if (cleanFloat(volume.to - volume.from) > maxVolumeRise) {
      rises.push({ kind: "volume", week, ...volume });
    }
    return rises;
  });
}
