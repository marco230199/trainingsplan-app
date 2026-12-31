import { daysBetween, formatDate, type IsoDate } from "../../data/dates";
import { formatNumber, formatPercent, formatSigned } from "../../engine/format";
import { possibleTrainings } from "../../engine/formulas/f13TargetDate";
import { planCourse, timesPerWeek } from "../../engine/plan/course";
import type { PlanBlock, PlanInput } from "../../engine/types";

/** Die häufigste Übung dient als Beispiel, wenn Übungen verschieden oft vorkommen. */
export function exampleFrequency(input: Pick<PlanInput, "days" | "exercises">): number {
  const followers = input.exercises.filter(({ blocks }) => blocks === undefined);
  return Math.max(1, ...followers.map(({ exercise }) => timesPerWeek(input, exercise.id)));
}

/** Was sich in einem Abschnitt von Training zu Training ändert und was über die ganze Dauer herauskommt. */
export function describeSteps(block: PlanBlock, perWeek: number): string {
  const course = planCourse([block], perWeek);
  const first = course[0];
  const last = course.at(-1);
  if (!first || !last) return "";
  if (block.custom) {
    return "Alle Trainings einer Woche bekommen genau die Werte aus deiner Tabelle.";
  }
  const volumes = `von ${formatPercent(first.volumeShare)} auf ${formatPercent(last.volumeShare)}`;
  const rate = block.params.weeklyVolumeRate;
  if (rate !== undefined) {
    const perTraining = (1 + rate) ** (1 / perWeek) - 1;
    return `Volumen ${formatSigned(perTraining, 2)} % pro Training, über den Abschnitt ${volumes}.`;
  }
  const steps = Math.max(1, course.length - 1);
  const intensityStep = (last.intensityMax - first.intensityMax) / steps;
  const volumeStep = (last.volumeShare - first.volumeShare) / steps;
  return (
    `Intensität ${formatSigned(intensityStep, 2)} Prozentpunkte pro Training, über den Abschnitt von ` +
    `${formatPercent(first.intensityMax)} auf ${formatPercent(last.intensityMax)}. ` +
    `Volumen ${formatSigned(volumeStep, 2)} Prozentpunkte pro Training, ${volumes}.`
  );
}

/**
 * Reicht die Zeit bis zum Zieldatum? Eine Meldung je Abschnitt mit Zieldatum.
 * openWeeks: Planwoche jedes offenen Trainings.
 */
export function targetMessages(
  blocks: readonly PlanBlock[],
  openWeeks: readonly number[],
  trainingsPerWeek: number,
  today: IsoDate,
): string[] {
  let endWeek = 0;
  return blocks.flatMap(({ weeks, targetDate }) => {
    endWeek += weeks;
    const lastWeek = endWeek;
    const open = openWeeks.filter((week) => week < lastWeek).length;
    if (targetDate === undefined || open === 0) return [];
    const possible = possibleTrainings(daysBetween(today, targetDate), trainingsPerWeek);
    const date = formatDate(targetDate);
    if (possible === 0) {
      return [`Das Zieldatum ${date} ist vorbei. Der Plan geht in normalen Schritten weiter.`];
    }
    if (possible < open) {
      return [
        `Bis zum ${date} passen noch etwa ${possible} von ${open} Trainings. Die Schritte werden deshalb größer.`,
      ];
    }
    const spareWeeks = Math.floor((possible - open) / trainingsPerWeek);
    return spareWeeks >= 1
      ? [
          `Bis zum ${date} ist mehr Zeit als nötig. Der Abschnitt ist etwa ${formatNumber(spareWeeks)} ${spareWeeks === 1 ? "Woche" : "Wochen"} früher fertig.`,
        ]
      : [];
  });
}
