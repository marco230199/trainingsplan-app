import { formatPercent } from "../format";
import type { Rng } from "../rng";
import type { BlockWeek, Explanation, PlanBlock, WeekCourse, WeekValues } from "../types";
import { floorTolerant } from "../numeric";
import { getPlanMode } from "./index";

/** Kennung für Abschnitte, deren Wochen der Nutzer selbst festgelegt hat. */
export const CUSTOM_MODE_ID = "custom";

/** Einheitliche Sicht auf einen Abschnitt, egal ob fertiger oder eigener Modus. */
export interface BlockMode {
  name: string;
  usesRandomness: boolean;
  /** Lässt sich mit einem Zieldatum verbinden (F13). */
  hasTarget: boolean;
  courseAt(at: BlockWeek): WeekCourse;
  intensityFor(at: BlockWeek, rng: Rng): number;
  explainCourse(at: BlockWeek): { intensity: Explanation; volume: Explanation };
}

export function modeOfBlock(block: PlanBlock): BlockMode {
  if (block.custom) return customMode(block.custom.name, block.custom.weeks);
  const mode = getPlanMode(block.modeId);
  const { params } = block;
  return {
    name: mode.name,
    usesRandomness: mode.usesRandomness,
    hasTarget: mode.hasTarget,
    courseAt: (at) => mode.courseAt(at, params),
    intensityFor: (at, rng) => mode.intensityFor(at, params, rng),
    explainCourse: (at) => mode.explainCourse(at, params),
  };
}

/**
 * Eigener Modus: Jede Woche steht mit ihren Werten in einer Tabelle, es wird nichts berechnet.
 * Alle Trainings einer Woche bekommen deshalb genau die eingetragenen Werte.
 */
function customMode(name: string, weeks: readonly WeekValues[]): BlockMode {
  const valuesAt = ({ week }: BlockWeek): WeekValues => {
    const index = floorTolerant(week);
    const values = weeks[index];
    if (!values) throw new Error(`Im Modus „${name}“ fehlt Woche ${index + 1}`);
    return values;
  };
  const explainValue = (at: BlockWeek, share: number, reference: string): Explanation => ({
    formulaIds: [],
    steps: [
      `Woche ${floorTolerant(at.week) + 1} im Modus „${name}“, von dir festgelegt: ${formatPercent(share)} ${reference}`,
    ],
  });
  return {
    name,
    usesRandomness: false,
    hasTarget: true,
    courseAt(at) {
      const { intensity, volumeShare } = valuesAt(at);
      return { intensityMin: intensity, intensityMax: intensity, volumeShare };
    },
    intensityFor: (at) => valuesAt(at).intensity,
    explainCourse: (at) => ({
      intensity: explainValue(at, valuesAt(at).intensity, "des ORM"),
      volume: explainValue(at, valuesAt(at).volumeShare, "des Startvolumens"),
    }),
  };
}
