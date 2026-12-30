import { newId } from "../../data/id";
import { linearCourse } from "../../engine/formulas/f10LinearCourse";
import { roundToStep } from "../../engine/numeric";
import type { WeekValues } from "../../engine/types";

/** Zeile der Wochentabelle während der Eingabe. null = leer oder keine Zahl. */
export interface WeekDraft {
  /** Nur für die Anzeige, wird nicht gespeichert. */
  key: string;
  intensity: number | null;
  volumeShare: number | null;
}

export function toWeekDrafts(weeks: readonly WeekValues[]): WeekDraft[] {
  return weeks.map((week) => ({ ...week, key: newId() }));
}

export function weekProblems(weeks: readonly WeekDraft[]): string[] {
  if (weeks.length === 0) return ["Füge mindestens eine Woche hinzu."];
  return weeks.flatMap(({ intensity, volumeShare }, index) => {
    const missing = [
      ...(isPositive(intensity) ? [] : ["eine Intensität"]),
      ...(isPositive(volumeShare) ? [] : ["ein Volumen"]),
    ];
    return missing.length === 0
      ? []
      : [`Woche ${index + 1} braucht ${missing.join(" und ")} über 0 %.`];
  });
}

/** null, solange Angaben fehlen. */
export function toWeekValues(weeks: readonly WeekDraft[]): WeekValues[] | null {
  if (weekProblems(weeks).length > 0) return null;
  return weeks.map(({ intensity, volumeShare }) => ({
    intensity: intensity ?? 0,
    volumeShare: volumeShare ?? 0,
  }));
}

function isPositive(value: number | null): value is number {
  return value !== null && value > 0;
}

export interface FillValues {
  weeks: number;
  intensityStart: number;
  intensityEnd: number;
  volumeStart: number;
  volumeEnd: number;
}

/** 0,1 %. Automatisch erzeugte Werte werden gerundet, damit genau das gilt, was in der Tabelle steht. */
const TABLE_STEP = 0.001;

export function roundForTable(share: number): number {
  return roundToStep(share, TABLE_STEP);
}

/** Gleich große Schritte vom Anfangs- zum Endwert (F10). */
export function fillWeeks(values: FillValues): WeekDraft[] {
  const { weeks } = values;
  return toWeekDrafts(
    Array.from({ length: weeks }, (_, week) => ({
      intensity: roundForTable(linearCourse(values.intensityStart, values.intensityEnd, week, weeks)),
      volumeShare: roundForTable(linearCourse(values.volumeStart, values.volumeEnd, week, weeks)),
    })),
  );
}
