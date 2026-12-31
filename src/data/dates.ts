/** Kalendertag als Text, z. B. "2026-12-29". Ohne Uhrzeit gibt es keine Probleme mit Zeitzonen. */
export type IsoDate = string;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const DAYS_PER_WEEK = 7;

/** Index 0 = Montag. */
export const WEEKDAYS = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
] as const;

export function today(): IsoDate {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Tage von einem Datum bis zu einem anderen, negativ in die Vergangenheit. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY;
}

/** Planwoche, in die ein Datum fällt. Tage vor dem Start zählen zur ersten Woche (0). */
export function planWeekOf(startDate: IsoDate, date: IsoDate): number {
  return Math.max(0, Math.floor(daysBetween(startDate, date) / DAYS_PER_WEEK));
}

/** 0 = Montag bis 6 = Sonntag. */
export function weekdayOf(date: IsoDate): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % DAYS_PER_WEEK;
}

/** Eine Planwoche beginnt am Wochentag des Startdatums. */
export function daysAfterStart(startDate: IsoDate, weekday: number): number {
  return (weekday - weekdayOf(startDate) + DAYS_PER_WEEK) % DAYS_PER_WEEK;
}

export function sessionDate(startDate: IsoDate, week: number, weekday: number): IsoDate {
  return addDays(startDate, week * DAYS_PER_WEEK + daysAfterStart(startDate, weekday));
}

export function formatDate(date: IsoDate): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("de-DE", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
