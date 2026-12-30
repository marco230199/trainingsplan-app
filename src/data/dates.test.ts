import { expect, it } from "vitest";
import { addDays, isIsoDate, planWeekOf, sessionDate, weekdayOf } from "./dates";

it("kennt Wochentage und überspringt keine Tage bei der Zeitumstellung", () => {
  expect(weekdayOf("2026-12-28")).toBe(0);
  expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

it("legt Trainings auf den ersten passenden Wochentag ab dem Start", () => {
  const wednesday = "2026-12-30";
  expect(sessionDate(wednesday, 0, 2)).toBe("2026-12-30");
  expect(sessionDate(wednesday, 0, 0)).toBe("2027-01-04");
  expect(sessionDate(wednesday, 1, 2)).toBe("2027-01-06");
});

it("ordnet ein Datum der Planwoche zu", () => {
  expect(planWeekOf("2027-01-04", "2027-01-10")).toBe(0);
  expect(planWeekOf("2027-01-04", "2027-01-11")).toBe(1);
  expect(planWeekOf("2027-01-04", "2026-12-01")).toBe(0);
});

it("erkennt ungültige Daten", () => {
  expect(isIsoDate("2027-02-28")).toBe(true);
  expect(isIsoDate("2027-02-30")).toBe(false);
  expect(isIsoDate("")).toBe(false);
});
