import type { IsoDate } from "./dates";
import { trainingDayId } from "./planDays";
import type { DatedSession, PlannedSessionRecord } from "./schema";

export interface MergedSessions {
  /** Bleiben unverändert: begonnen, absolviert oder schon vorbei. */
  kept: PlannedSessionRecord[];
  /** Ersetzen alle übrigen Trainings. */
  added: DatedSession[];
}

/**
 * Planänderung: Neu berechnet werden nur Trainings ab heute, die noch nicht begonnen wurden.
 * Jeder Trainingstag kommt pro Woche höchstens so oft vor wie eingestellt. Wer am Montag trainiert
 * hat und den Tag auf Freitag verschiebt, bekommt in dieser Woche also kein zusätzliches Training.
 */
export function mergeSessions(
  existing: PlannedSessionRecord[],
  startedIds: ReadonlySet<string>,
  generated: DatedSession[],
  today: IsoDate,
): MergedSessions {
  const kept = existing.filter((session) => startedIds.has(session.id) || session.date < today);

  const added = [...new Set(generated.map(weekAndDay))].flatMap((key) => {
    const planned = generated.filter((session) => weekAndDay(session) === key);
    const keptHere = kept.filter((session) => weekAndDay(session) === key);
    const missingCount = Math.max(0, planned.length - keptHere.length);
    const possible = planned
      .filter((session) => session.date >= today)
      .filter((session) => !keptHere.some((other) => other.date === session.date))
      .sort((a, b) => a.date.localeCompare(b.date));
    // Bei mehr Terminen als nötig gelten die späteren, damit Zeit zur Erholung bleibt.
    return possible.slice(Math.max(0, possible.length - missingCount));
  });
  return { kept, added };
}

function weekAndDay(session: DatedSession): string {
  return `${session.week}/${trainingDayId(session.dayId)}`;
}
