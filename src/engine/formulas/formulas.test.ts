import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { SOURCES } from "../sources";
import type { EngineExercise, SetsAndReps } from "../types";
import { ALL_FORMULAS } from ".";
import { intensityForReps, possibleReps } from "./f1PossibleReps";
import { workReps } from "./f2WorkReps";
import { createForecastOrmModel } from "./f3OrmForecast";
import { startVolume } from "./f4StartVolume";
import { drawIntensity, gridSize, type IntensityRange } from "./f6DrawIntensity";
import { PlanNotComputableError, planSetsAndReps } from "./f7SetsAndReps";
import { sessionHints } from "./f8Hints";
import { estimateOrm } from "./f9EstimateOrm";

const bench: EngineExercise = {
  id: "bench",
  curveId: "bench",
  weightStepKg: 2.5,
  bodyweightFactor: 0,
  muscleShares: { Brust: 1, Trizeps: 0.5 },
};
const pullUp: EngineExercise = {
  id: "pull-up",
  curveId: "general",
  weightStepKg: 2.5,
  bodyweightFactor: 1,
  muscleShares: { Rücken: 1 },
};
const common = { bodyweightKg: 80, minSets: 3, repsInReserve: 2 };

describe("F1: mögliche Wiederholungen", () => {
  it.each([
    ["bench", 65, 16.67],
    ["bench", 70, 14.12],
    ["bench", 75, 11.52],
    ["bench", 80, 8.83],
    ["bench", 85, 6.24],
    ["bench", 90, 4.12],
    ["bench", 100, 1],
    ["general", 65, 17.13],
    ["general", 70, 14.82],
    ["general", 75, 12.38],
    ["general", 80, 9.76],
    ["general", 85, 7.16],
    ["general", 90, 4.94],
    ["general", 100, 1],
  ] as const)("%s bei %i %% ergibt %f", (curve, percent, expected) => {
    expect(possibleReps(curve, percent / 100)).toBeCloseTo(expected, 2);
  });

  it("lässt sich über den ganzen Bereich umkehren", () => {
    for (const curve of ["bench", "general"] as const) {
      for (let percent = 40; percent <= 100; percent++) {
        const reps = possibleReps(curve, percent / 100);
        expect(intensityForReps(curve, reps)).toBeCloseTo(percent / 100, 9);
      }
    }
  });
});

describe("F2: Arbeitswiederholungen", () => {
  it("rundet ab und bleibt bei mindestens 1", () => {
    expect(workReps(11.14, 2)).toBe(9);
    expect(workReps(3.9999999999999, 2)).toBe(2);
    expect(workReps(1, 2)).toBe(1);
  });
});

describe("F3: ORM-Prognose", () => {
  const model = createForecastOrmModel({ yearlyGain: 0.1, flatteningWeeks: 6.5 });
  it.each([
    [0, 100.0],
    [1, 100.65],
    [4, 102.18],
    [8, 103.65],
    [12, 104.76],
    [26, 107.32],
    [52, 110.0],
    [520, 120.0],
  ])("Woche %i ergibt %f kg", (week, expected) => {
    expect(model.predict(100, week)).toBeCloseTo(expected, 2);
  });
});

describe("F4: Startvolumen", () => {
  it("ergibt 2.025 kg für Bankdrücken mit ORM 100 kg", () => {
    const volume = startVolume({
      curveId: "bench",
      startOrmKg: 100,
      startSets: 3,
      referenceIntensity: 0.75,
      repsInReserve: 2,
    });
    expect(volume).toBeCloseTo(2025, 6);
  });
});

describe("F6: Raster", () => {
  const drawAt = (position: number, range: IntensityRange) =>
    drawIntensity(range, { next: () => position, derive: () => createRng("") });

  it("enthält beide Grenzen", () => {
    const range = { min: 0.7, max: 0.8, step: 0.025 };
    expect(gridSize(range)).toBe(5);
    expect(drawAt(0, range)).toBe(0.7);
    expect(drawAt(0.7, range)).toBe(0.775);
    expect(drawAt(0.999, range)).toBe(0.8);
    expect(gridSize({ min: 0.65, max: 0.9, step: 0.025 })).toBe(11);
    expect(gridSize({ min: 0.75, max: 0.75, step: 0.025 })).toBe(1);
  });
});

describe("F7: Sätze und Wiederholungen", () => {
  it.each([
    [0.7, 70, [10, 9, 9, 9], 2590],
    [0.75, 75, [9, 9, 8, 8], 2550],
    [0.8, 80, [6, 6, 5, 5, 5, 5], 2560],
    [0.85, 85, [4, 4, 4, 4, 4, 4, 3, 3], 2550],
    [0.9, 90, Array<number>(14).fill(2), 2520],
  ])("Bankdrücken bei %f", (intensity, loadKg, repsPerSet, plannedVolumeKg) => {
    const result = planSetsAndReps({
      ...common,
      exercise: bench,
      ormKg: 100,
      targetVolumeKg: 2560,
      intensity,
    });
    expect(result).toMatchObject({ loadKg, repsPerSet, plannedVolumeKg, hints: [] });
  });

  it.each([
    [0.7, 0, 72.73, [10, 10, 10], ["belowBodyweight"]],
    [0.8, 7.5, 79.55, [7, 7, 7, 6], []],
  ])("Klimmzüge bei %f", (intensity, externalLoadKg, actualPercent, repsPerSet, hintCodes) => {
    const result = planSetsAndReps({
      ...common,
      exercise: pullUp,
      ormKg: 110,
      targetVolumeKg: 2400,
      intensity,
    });
    expect(result).toMatchObject({ externalLoadKg, repsPerSet });
    expect(result.actualIntensity * 100).toBeCloseTo(actualPercent, 2);
    expect(result.hints.map((hint) => hint.code)).toEqual(hintCodes);
  });

  it("plant bei winzigem ORM den kleinsten Gewichtsschritt statt 0 kg", () => {
    const result = planSetsAndReps({
      ...common,
      exercise: bench,
      ormKg: 1,
      targetVolumeKg: 10,
      intensity: 0.7,
    });
    expect(result.loadKg).toBe(2.5);
    expect(result.hints.map((hint) => hint.code)).toEqual(["raisedToSmallestStep"]);
  });

  it("meldet unberechenbar viele Sätze, statt abzustürzen", () => {
    const input = { ...common, exercise: bench, ormKg: 100, targetVolumeKg: 1e15, intensity: 0.7 };
    expect(() => planSetsAndReps(input)).toThrow(PlanNotComputableError);
  });

  it("hält die allgemeinen Regeln für viele Eingaben ein", () => {
    const violations: SetsAndReps[] = [];
    let checked = 0;
    for (const exercise of [bench, pullUp]) {
      for (let ormKg = 85; ormKg <= 250; ormKg += 7.3) {
        for (let targetVolumeKg = 50; targetVolumeKg <= 9000; targetVolumeKg += 331) {
          for (let percent = 50; percent <= 100; percent += 2.5) {
            const result = planSetsAndReps({
              ...common,
              exercise,
              ormKg,
              targetVolumeKg,
              intensity: percent / 100,
            });
            const deviation = Math.abs(result.plannedVolumeKg - targetVolumeKg);
            const rulesHold =
              Math.max(...result.repsPerSet) <= result.workReps &&
              Math.min(...result.repsPerSet) >= 1 &&
              (targetVolumeKg < result.loadKg || deviation <= result.loadKg / 2 + 1e-6);
            checked++;
            if (!rulesHold) violations.push(result);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(20_000);
    expect(violations).toEqual([]);
  });
});

describe("F8: Hinweise", () => {
  const thresholds = { maxSetsPerExercise: 6, maxSetsPerMuscle: 11 };
  it("meldet erst oberhalb der Schwellen", () => {
    expect(sessionHints([{ exercise: bench, sets: 6 }], thresholds)).toEqual([]);
    expect(sessionHints([{ exercise: bench, sets: 7 }], thresholds)).toEqual([
      { code: "manySetsPerExercise", exerciseId: "bench", sets: 7, threshold: 6 },
    ]);
  });

  it("zählt indirekte Sätze halb", () => {
    const dips: EngineExercise = { ...bench, id: "dips", muscleShares: { Trizeps: 1 } };
    const session = (dipSets: number) => [
      { exercise: bench, sets: 6 },
      { exercise: dips, sets: dipSets },
    ];
    const relaxed = { ...thresholds, maxSetsPerExercise: 99 };
    expect(sessionHints(session(8), relaxed)).toEqual([]);
    expect(sessionHints(session(9), relaxed)).toEqual([
      { code: "manySetsPerMuscle", muscle: "Trizeps", sets: 12, threshold: 11 },
    ]);
  });
});

describe("F9: ORM schätzen", () => {
  it("rechnet F1 zurück", () => {
    const estimate = (loadKg: number, maxReps: number) =>
      estimateOrm({ curveId: "bench", loadKg, maxReps, accurateUpToReps: 10 });
    expect(estimate(90, 4.12).ormKg).toBeCloseTo(100, 6);
    expect(estimate(100, 1).ormKg).toBeCloseTo(100, 6);
    expect(estimate(70, 10).lowAccuracy).toBe(false);
    expect(estimate(70, 11).lowAccuracy).toBe(true);
  });
});

describe("Metadaten", () => {
  it("verweisen nur auf vorhandene Quellen, und nur Annahmen kommen ohne Quelle aus", () => {
    const knownIds = SOURCES.map((source) => source.id);
    for (const formula of ALL_FORMULAS) {
      expect(knownIds).toEqual(expect.arrayContaining(formula.sourceIds));
      if (formula.sourceIds.length === 0) expect(formula.evidence).toBe("annahme");
    }
  });
});
