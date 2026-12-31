import { WEEKDAYS } from "../../data/dates";
import type { PlanDay } from "../../data/schema";
import type { DayShift, PlanBlock } from "../../engine/types";
import { planCourse } from "../../engine/plan/course";
import { shiftedIntensity } from "../../engine/formulas/f11DayShift";

/** Abweichung eines Termins während der Eingabe. null = Feld leer oder keine Zahl. */
export type ShiftDraft = Record<keyof DayShift, number | null>;

/** Schlüssel aus Trainingstag und Wochentag. Fehlende Termine haben keine Abweichung. */
export type ShiftDrafts = Record<string, ShiftDraft>;

export const NO_SHIFT: DayShift = { intensity: 0, volume: 0 };

/** Vorlagen als Ausgangspunkt. Die Zahlen sind Annahmen und lassen sich pro Tag ändern. */
export const SHIFT_PRESETS = [
  { value: "light", label: "Leicht", shift: { intensity: -0.05, volume: 0.1 } },
  { value: "normal", label: "Normal", shift: NO_SHIFT },
  { value: "heavy", label: "Schwer", shift: { intensity: 0.05, volume: -0.1 } },
] as const satisfies { value: string; label: string; shift: DayShift }[];

export function shiftKey(dayId: string, weekday: number): string {
  return `${dayId}/${weekday}`;
}

/** Name eines Termins. Bei freien Tagen gibt es keinen Wochentag, nur die Reihenfolge. */
export function appointmentLabel(day: PlanDay, weekday: number, isFree: boolean): string {
  const name = day.name || "Trainingstag";
  if (!isFree) return `${name}, ${WEEKDAYS[weekday] ?? ""}`;
  return day.weekdays.length === 1
    ? name
    : `${name}, ${day.weekdays.indexOf(weekday) + 1}. Mal in der Woche`;
}

/** Zum Bearbeiten eines gespeicherten Plans. null = alle Tage gleich. */
export function toShiftDrafts(days: readonly PlanDay[]): ShiftDrafts | null {
  const entries = days.flatMap((day) =>
    (day.shifts ?? []).map(({ weekday, intensity, volume }): [string, ShiftDraft] => [
      shiftKey(day.id, weekday),
      { intensity, volume },
    ]),
  );
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** Schreibt die Abweichungen an die Trainingstage. Tage ohne Abweichung bekommen kein Feld. */
export function withShifts(days: readonly PlanDay[], drafts: ShiftDrafts | null): PlanDay[] {
  return days.map(({ id, name, weekdays, exerciseIds }) => {
    const shifts = weekdays.flatMap((weekday) => {
      const draft = drafts?.[shiftKey(id, weekday)];
      const intensity = draft?.intensity ?? 0;
      const volume = draft?.volume ?? 0;
      return intensity === 0 && volume === 0 ? [] : [{ weekday, intensity, volume }];
    });
    return { id, name, weekdays, exerciseIds, ...(shifts.length > 0 ? { shifts } : {}) };
  });
}

/** Nur Unmögliches: leere Felder und Werte, die auf 0 % oder darunter führen. */
export function shiftProblems(
  days: readonly PlanDay[],
  drafts: ShiftDrafts | null,
  courses: readonly PlanBlock[][],
  isFree: boolean,
): string[] {
  if (!drafts) return [];
  const lowestIntensity = Math.min(
    ...courses.flatMap((blocks) => planCourse(blocks).map((week) => week.intensityMin)),
  );
  return days.flatMap((day) =>
    day.weekdays.flatMap((weekday) => {
      const { intensity, volume } = drafts[shiftKey(day.id, weekday)] ?? NO_SHIFT;
      const place = appointmentLabel(day, weekday, isFree);
      if (intensity === null || volume === null) {
        return [`${place}: Gib beide Abweichungen an, 0 für keine.`];
      }
      return [
        ...(shiftedIntensity(lowestIntensity, { intensity, volume }) > 0
          ? []
          : [`${place}: Die Intensität würde auf 0 % oder darunter sinken.`]),
        ...(volume > -1 ? [] : [`${place}: Das Volumen würde auf 0 oder darunter sinken.`]),
      ];
    }),
  );
}
