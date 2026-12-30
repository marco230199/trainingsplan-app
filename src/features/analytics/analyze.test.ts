import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { AppDatabase } from "../../data/db";
import { createRepositories } from "../../data/repositories";
import type { PlannedSessionRecord } from "../../data/schema";
import { summarizePerformed } from "../../engine/performed";
import type { PlannedExercise } from "../../engine/types";
import {
  exercisesWithData,
  feelingsOf,
  mondayOf,
  muscleSetsInWeek,
  trainingPoints,
  type AnalyticsData,
} from "./analyze";

describe("Bewertungen", () => {
  it("zeigt nur die gewählte Übung, neueste zuerst", () => {
    const training = (id: string, date: string, exerciseId: string) =>
      ({
        id,
        date,
        feedback: [{ exerciseId, feeling: "easy", completedSetIds: [] }],
      }) as unknown as AnalyticsData["finished"][number];
    const finished = [
      training("1", "2027-01-04", "a"),
      training("2", "2027-01-11", "a"),
      training("3", "2027-01-12", "b"),
      { ...training("4", "2027-01-13", "a"), feedback: undefined },
    ];
    const data: AnalyticsData = { planned: [], sets: [], orms: [], finished };
    expect(feelingsOf(data, "a").map(({ sessionId }) => sessionId)).toEqual(["2", "1"]);
  });
});

describe("Volumen und Intensität", () => {
  it("rechnet nach der Definition aus der Anleitung", () => {
    const summary = summarizePerformed([
      { loadKg: 70, reps: 10, ormKg: 100 },
      { loadKg: 80, reps: 5, ormKg: 100 },
    ]);
    expect(summary).toMatchObject({ sets: 2, totalReps: 15, volumeKg: 1100 });
    expect(summary.intensity).toBeCloseTo(1100 / 1500, 12);
  });

  it("lässt die Intensität ohne ORM oder ohne Wiederholungen offen", () => {
    expect(summarizePerformed([{ loadKg: 70, reps: 10, ormKg: null }]).intensity).toBeNull();
    expect(summarizePerformed([{ loadKg: 70, reps: 0, ormKg: 100 }]).intensity).toBeNull();
    expect(summarizePerformed([])).toMatchObject({ sets: 0, volumeKg: 0, intensity: null });
  });
});

async function setup() {
  const repos = createRepositories(new AppDatabase(crypto.randomUUID()));
  const exercises = await repos.exercises.list();
  const bench = exercises[0];
  if (!bench) throw new Error("Startübungen fehlen");
  await repos.orms.add({
    exerciseId: bench.id,
    ormKg: 100,
    date: "2027-01-01",
    origin: "tested",
    bodyLoadKg: 0,
  });

  // Mittwoch: ein Aufwärmsatz, zwei erledigte Sätze, ein offener, der beim Beenden ausgelassen wird.
  const id = await repos.trainings.startFree("2027-01-06");
  await repos.trainings.addExercise(id, bench.id);
  const addSet = async (externalLoadKg: number, reps: number, isWarmup = false) => {
    const setId = await repos.trainings.addSet(id, bench.id, isWarmup);
    await repos.trainings.updateSet(setId, { externalLoadKg, reps, status: "done" });
  };
  await addSet(70, 10);
  await addSet(80, 5);
  await addSet(40, 10, true);
  await repos.trainings.finish(id);

  const exercise = { exerciseId: bench.id, repsPerSet: [10, 10, 9], plannedVolumeKg: 2030 };
  const session = (sessionId: string, date: string) =>
    ({ id: sessionId, date, exercises: [exercise as PlannedExercise] }) as PlannedSessionRecord;
  const data: AnalyticsData = {
    planned: [session("done", "2027-01-04"), session("open", "2027-01-11")],
    finished: (await repos.trainings.list()).map((training) => ({
      ...training,
      plannedSessionId: "done",
    })),
    sets: await repos.trainings.allSets(),
    orms: await repos.orms.list(),
  };
  return { data, exercises, bench };
}

describe("Auswertung", () => {
  it("ordnet Soll und Ist einander zu und zählt nur erledigte Arbeitssätze", async () => {
    const { data, exercises, bench } = await setup();
    const points = trainingPoints(data, bench.id);
    expect(points.map((point) => point.date)).toEqual(["2027-01-06", "2027-01-11"]);
    expect(points[0]?.planned?.plannedVolumeKg).toBe(2030);
    expect(points[0]?.performed).toMatchObject({ sets: 2, volumeKg: 1100 });
    expect(points[1]?.performed).toBeNull();
    expect(exercisesWithData(data, exercises)).toEqual([bench]);
  });

  it("summiert Sätze je Muskelgruppe und Kalenderwoche, indirekte halb", async () => {
    const { data, exercises } = await setup();
    expect(mondayOf("2027-01-10")).toBe("2027-01-04");
    const week = muscleSetsInWeek(data, exercises, "2027-01-04");
    expect(week).toContainEqual({ muscle: "Brust", planned: 3, performed: 2 });
    const chest = week.find(({ muscle }) => muscle === "Brust");
    const triceps = week.find(({ muscle }) => muscle === "Trizeps");
    expect(triceps?.planned).toBe(1.5);
    expect(triceps?.performed).toBe((chest?.performed ?? 0) / 2);
    expect(muscleSetsInWeek(data, exercises, "2027-01-18")).toEqual([]);
  });
});
