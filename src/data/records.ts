import type { IsoDate } from "./dates";
import type { OrmEntryRecord, UserRecord } from "./schema";

/** Zuletzt gültiges Körpergewicht oder null. */
export function latestBodyweight(user: UserRecord): number | null {
  return user.bodyweights.at(-1)?.kg ?? null;
}

/** Körpergewicht, das an diesem Tag galt. Vor dem ersten Eintrag zählt der erste. */
export function bodyweightOn(user: UserRecord, date: IsoDate): number | null {
  const entry = user.bodyweights.findLast((candidate) => candidate.date <= date);
  return (entry ?? user.bodyweights[0])?.kg ?? null;
}

/** Neuester Eintrag zuerst. Am selben Tag zählt der zuletzt gespeicherte. */
export function sortOrms(entries: OrmEntryRecord[]): OrmEntryRecord[] {
  return entries.toSorted(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );
}

/** Aktuelles ORM je Übung, auf Wunsch zu einem früheren Datum. Erwartet Einträge aus sortOrms. */
export function currentOrms(
  entries: OrmEntryRecord[],
  until?: IsoDate,
): Map<string, OrmEntryRecord> {
  const result = new Map<string, OrmEntryRecord>();
  for (const entry of entries) {
    if (until !== undefined && entry.date > until) continue;
    if (!result.has(entry.exerciseId)) result.set(entry.exerciseId, entry);
  }
  return result;
}
