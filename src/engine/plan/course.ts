import { modeOfBlock } from "../modes/blockMode";
import { cleanFloat } from "../numeric";
import type { BlockWeek, PlanBlock, PlanExerciseInput, PlanInput, WeekCourse } from "../types";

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

/** Findet zu einer Planwoche den Abschnitt und die Woche darin. */
export function locateWeek(blocks: readonly PlanBlock[], planWeek: number): LocatedWeek {
  let firstWeek = 0;
  for (const [blockIndex, block] of blocks.entries()) {
    const week = planWeek - firstWeek;
    if (week < block.weeks) return { block, blockIndex, at: { week, weeks: block.weeks } };
    firstWeek += block.weeks;
  }
  throw new Error(`Planwoche ${planWeek} liegt hinter dem letzten Abschnitt`);
}

export interface PlanWeekCourse extends WeekCourse {
  week: number;
  blockIndex: number;
}

/** Intensität und Volumen für jede Woche des Plans, z. B. für das Diagramm. */
export function planCourse(blocks: readonly PlanBlock[]): PlanWeekCourse[] {
  return Array.from({ length: totalWeeks(blocks) }, (_, week) => {
    const { block, blockIndex, at } = locateWeek(blocks, week);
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
