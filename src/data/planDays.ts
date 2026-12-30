import type { DayShift } from "../engine/types";
import type { PlanDay } from "./schema";

/**
 * Ein Trainingstag kann an mehreren Wochentagen stattfinden. Jeder Termin braucht für die
 * Auslosung eine eigene Kennung: der erste die ID des Tages, weitere "ID#2", "ID#3" usw.
 */
const SEPARATOR = "#";

export interface DayOccurrence {
  id: string;
  weekday: number;
  exerciseIds: string[];
  shift?: DayShift;
}

export function occurrencesOf(day: PlanDay): DayOccurrence[] {
  return day.weekdays.map((weekday, index) => {
    const shift = day.shifts?.find((candidate) => candidate.weekday === weekday);
    return {
      id: index === 0 ? day.id : `${day.id}${SEPARATOR}${index + 1}`,
      weekday,
      exerciseIds: day.exerciseIds,
      ...(shift ? { shift: { intensity: shift.intensity, volume: shift.volume } } : {}),
    };
  });
}

/** ID des Trainingstags zu einem Termin. */
export function trainingDayId(occurrenceId: string): string {
  return occurrenceId.split(SEPARATOR)[0] ?? occurrenceId;
}

/** Trainingstag, zu dem ein geplantes Training gehört. */
export function findDay(days: PlanDay[], occurrenceId: string): PlanDay | undefined {
  const id = trainingDayId(occurrenceId);
  return days.find((day) => day.id === id);
}
