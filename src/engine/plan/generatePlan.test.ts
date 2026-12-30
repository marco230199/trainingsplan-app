import { describe, expect, it } from "vitest";
import { DEFAULT_EXERCISES } from "../../data/defaultExercises";
import { createRng, type Rng } from "../rng";
import { DEFAULT_MODE, getPlanMode, PLAN_MODES } from "../modes";
import { CUSTOM_MODE_ID } from "../modes/blockMode";
import type { NumericParams, PlanBlock, PlanInput } from "../types";
import { BASE_PARAMS } from "./baseParams";
import { largeRises, planCourse } from "./course";
import { explain } from "./explain";
import { generatePlan, startOrmFromWeek } from "./generatePlan";

const { defaults } = BASE_PARAMS;

const block = (weeks: number, params: NumericParams = {}, modeId = DEFAULT_MODE.id): PlanBlock => ({
  modeId,
  weeks,
  params: { ...getPlanMode(modeId).defaults, ...params },
});

const fullPlan: PlanInput = {
  blocks: [block(8)],
  bodyweightKg: 80,
  exercises: DEFAULT_EXERCISES.map((exercise) => ({
    exercise,
    startOrmKg: 110,
    startVolume: { kind: "calculated" },
  })),
  days: [
    { id: "A", exerciseIds: ["bench-press", "pull-up", "lateral-raise"] },
    { id: "B", exerciseIds: ["squat", "deadlift", "calf-raise", "bench-press"] },
    { id: "C", exerciseIds: ["shoulder-press", "biceps-curl", "bulgarian-split-squat"] },
  ],
};

/** Liefert je Woche genau die vorgegebene Intensität. */
function fixedRng(intensityByWeek: number[]): Rng {
  const grid = [0.7, 0.725, 0.75, 0.775, 0.8];
  const forWeek = (week: number): Rng => ({
    next: () => (grid.indexOf(intensityByWeek[week] ?? Number.NaN) + 0.5) / grid.length,
    derive: () => forWeek(week),
  });
  return {
    next: () => 0,
    derive: (key) => forWeek(Number(/week:(\d+)/.exec(key)?.[1])),
  };
}

describe("Progressive Overload", () => {
  it("ergibt die vier Wochen Bankdrücken aus der Anleitung", () => {
    const input: PlanInput = {
      ...fullPlan,
      blocks: [block(4)],
      exercises: fullPlan.exercises.map((entry) => ({ ...entry, startOrmKg: 100 })),
      days: [{ id: "A", exerciseIds: ["bench-press"] }],
    };
    const sessions = generatePlan(input, defaults, fixedRng([0.7, 0.8, 0.725, 0.775]));
    const expected = [
      { orm: 100.0, volume: 2025.0, drawn: 0.7, load: 70, reps: [10, 10, 9] },
      { orm: 100.65, volume: 2075.6, drawn: 0.8, load: 80, reps: [7, 7, 6, 6] },
      { orm: 101.22, volume: 2127.5, drawn: 0.725, load: 72.5, reps: [10, 10, 9] },
      { orm: 101.73, volume: 2180.7, drawn: 0.775, load: 80, reps: [7, 7, 7, 6] },
    ];
    expect(sessions).toHaveLength(expected.length);
    expected.forEach((week, index) => {
      const planned = sessions[index]?.exercises[0];
      expect(planned?.ormKg).toBeCloseTo(week.orm, 2);
      expect(planned?.targetVolumeKg).toBeCloseTo(week.volume, 1);
      expect(planned).toMatchObject({
        drawnIntensity: week.drawn,
        loadKg: week.load,
        repsPerSet: week.reps,
      });
    });
  });

  it("ergibt bei gleichem Seed denselben Plan, bei anderem einen anderen", () => {
    const first = generatePlan(fullPlan, defaults, createRng("abc"));
    expect(first).toHaveLength(24);
    expect(generatePlan(fullPlan, defaults, createRng("abc"))).toEqual(first);
    expect(generatePlan(fullPlan, defaults, createRng("xyz"))).not.toEqual(first);
  });

  it("lost andere Trainings nicht neu aus, wenn eine Übung dazukommt", () => {
    const changed: PlanInput = {
      ...fullPlan,
      days: fullPlan.days.map((day) =>
        day.id === "A" ? { ...day, exerciseIds: ["squat", ...day.exerciseIds] } : day,
      ),
    };
    const before = generatePlan(fullPlan, defaults, createRng("abc"));
    const after = generatePlan(changed, defaults, createRng("abc"));
    const otherDays = (sessions: typeof before) => sessions.filter((s) => s.dayId !== "A");
    expect(otherDays(after)).toEqual(otherDays(before));
    expect(after[0]?.exercises.slice(1)).toEqual(before[0]?.exercises);
  });

  it("lost alle Rasterwerte etwa gleich oft aus", () => {
    // Ohne Volumensteigerung, sonst wüchse die Satzzahl über 1000 Wochen ins Unermessliche.
    const constantVolume = block(1000, { weeklyVolumeRate: 0 });
    const sessions = generatePlan(
      { ...fullPlan, blocks: [constantVolume] },
      defaults,
      createRng("verteilung"),
    );
    const counts = new Map<number, number>();
    const drawn = sessions.flatMap((s) => s.exercises.map((e) => e.drawnIntensity));
    for (const value of drawn) counts.set(value, (counts.get(value) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([0.7, 0.725, 0.75, 0.775, 0.8]);
    for (const count of counts.values()) expect(count / drawn.length).toBeCloseTo(0.2, 1);
  });

  it("nutzt manuelles Startvolumen und eigenen ORM-Zuwachs", () => {
    const input: PlanInput = {
      ...fullPlan,
      blocks: [block(53)],
      exercises: fullPlan.exercises.map((entry) => ({
        ...entry,
        startVolume: { kind: "manual", volumeKg: 3000 },
        yearlyOrmGain: 0.05,
      })),
    };
    const sessions = generatePlan(input, defaults, createRng("abc"));
    expect(sessions[0]?.exercises[0]?.targetVolumeKg).toBe(3000);
    expect(sessions.at(-1)?.exercises[0]?.ormKg).toBeCloseTo(115.5, 6);
  });

  it("übernimmt ein ORM aus einer späteren Woche so, dass die Prognose dort genau passt", () => {
    const startOrmKg = startOrmFromWeek(120, 5, null, defaults);
    const input: PlanInput = {
      ...fullPlan,
      exercises: fullPlan.exercises.map((entry) => ({ ...entry, startOrmKg })),
      days: [{ id: "A", exerciseIds: ["squat"] }],
    };
    const sessions = generatePlan(input, defaults, createRng("abc"));
    expect(sessions[5]?.exercises[0]?.ormKg).toBeCloseTo(120, 9);
    expect(startOrmFromWeek(120, 0, null, defaults)).toBe(120);
  });

  it("markiert viele Sätze, ohne sie zu begrenzen", () => {
    const heavy = block(8, { intensityMin: 0.9, intensityMax: 0.9 });
    const sessions = generatePlan({ ...fullPlan, blocks: [heavy] }, defaults, createRng("abc"));
    const benchPress = sessions[0]?.exercises[0];
    expect(benchPress?.repsPerSet.length).toBeGreaterThan(6);
    expect(sessions[0]?.hints.map((hint) => hint.code)).toContain("manySetsPerExercise");
  });

  it("prüft Parameter auf Unsinn, aber nicht auf Ungewöhnliches", () => {
    const isValid = (params: NumericParams) =>
      DEFAULT_MODE.paramsSchema.safeParse({ ...DEFAULT_MODE.defaults, ...params }).success;
    expect(isValid({})).toBe(true);
    expect(isValid({ weeklyVolumeRate: 2 })).toBe(true);
    expect(isValid({ intensityStep: 0 })).toBe(false);
    expect(isValid({ intensityMin: 0.9 })).toBe(false);
    expect(BASE_PARAMS.paramsSchema.safeParse({ ...defaults, startSets: 40 }).success).toBe(true);
  });
});

/** Bankdrücken mit 100 kg ORM, ein Training pro Woche. */
const benchPlan = (blocks: PlanBlock[]) => {
  const input: PlanInput = {
    ...fullPlan,
    blocks,
    exercises: fullPlan.exercises.map((entry) => ({ ...entry, startOrmKg: 100 })),
    days: [{ id: "A", exerciseIds: ["bench-press"] }],
  };
  const planned = generatePlan(input, defaults, createRng("abc")).flatMap((s) => s.exercises);
  return { input, planned };
};

describe("Modi und Abschnitte", () => {
  it("Progressive Overload bleibt gegenüber Version 1.1.0 unverändert", async () => {
    // Prüfsumme über alle Zahlen, vor dem Umbau auf Abschnitte mit dem alten Code erzeugt.
    const json = JSON.stringify(generatePlan(fullPlan, defaults, createRng("abc")));
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(json));
    const checksum = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    expect(checksum).toBe(
      "efbc941593c50fb3fede2813bfeda3bcfff43f3e08430944f558504f81ba3a3d",
    );
  });

  it("Gleichmäßig: feste Intensität, Volumen steigt", () => {
    const { planned } = benchPlan([block(8, {}, "steady")]);
    expect(planned.every((entry) => entry.drawnIntensity === 0.75)).toBe(true);
    expect(planned[0]).toMatchObject({ loadKg: 75, repsPerSet: [9, 9, 9] });
    expect(planned[7]).toMatchObject({ loadKg: 77.5, repsPerSet: [8, 8, 8, 7] });
    expect(planned[7]?.targetVolumeKg).toBeCloseTo(2025 * 1.025 ** 7, 6);
  });

  it("Gegenläufig: Intensität steigt, Volumen sinkt, beides genau bis zum Endwert", () => {
    const { planned } = benchPlan([block(8, {}, "opposing")]);
    expect(planned[0]).toMatchObject({ drawnIntensity: 0.65, loadKg: 65, repsPerSet: [11, 10, 10] });
    expect(planned[7]).toMatchObject({ drawnIntensity: 0.85, loadKg: 87.5, repsPerSet: [4, 4, 4, 4] });
    expect(planned[7]?.targetVolumeKg).toBeCloseTo(2025 * 0.7, 6);
    const oneWeek = benchPlan([block(1, {}, "opposing")]).planned;
    expect(oneWeek.map((entry) => entry.drawnIntensity)).toEqual([0.65]);
  });

  it("reiht Abschnitte aneinander, das ORM läuft weiter", () => {
    const { input, planned } = benchPlan([block(6, {}, "steady"), block(2, {}, "opposing")]);
    expect(planned.map((entry) => entry.drawnIntensity)).toEqual([
      ...Array<number>(6).fill(0.75),
      0.65,
      0.85,
    ]);
    // 100 % ist in jedem Abschnitt das Startvolumen des ganzen Plans.
    expect(planned[6]?.targetVolumeKg).toBe(2025);
    const orms = planned.map((entry) => entry.ormKg);
    expect(orms).toEqual([...orms].sort((a, b) => a - b));
    expect(planCourse(input.blocks).map((week) => week.blockIndex)).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
  });

  it("markiert große Anstiege, aber weder Rückgang noch Rückkehr nach leichter Woche", () => {
    const rises = (...blocks: PlanBlock[]) =>
      largeRises(planCourse(blocks), defaults).map(({ kind, week }) => [kind, week]);
    const easy = block(1, { intensity: 0.65, startVolumeShare: 0.5 }, "steady");
    const normal = block(4, { intensity: 0.75 }, "steady");
    const heavy = block(2, { intensity: 0.76 }, "steady");
    expect(rises(normal, easy, normal)).toEqual([]);
    expect(rises(easy, normal)).toEqual([["volume", 1]]);
    expect(rises(easy, heavy)).toEqual([
      ["intensity", 1],
      ["volume", 1],
    ]);
  });

  const wave: PlanBlock = {
    modeId: CUSTOM_MODE_ID,
    weeks: 3,
    params: {},
    custom: {
      name: "Welle",
      weeks: [
        { intensity: 0.7, volumeShare: 1 },
        { intensity: 0.85, volumeShare: 0.8 },
        { intensity: 0.6, volumeShare: 0.5 },
      ],
    },
  };

  it("eigener Modus: nutzt genau die Werte der Tabelle", () => {
    const { input, planned } = benchPlan([block(1, {}, "steady"), wave]);
    expect(planned.map((entry) => entry.drawnIntensity)).toEqual([0.75, 0.7, 0.85, 0.6]);
    expect(planned.map((entry) => entry.targetVolumeKg)).toEqual([2025, 2025, 1620, 1012.5]);
    const last = planned[3];
    if (!last) throw new Error("Training fehlt");
    const { targetVolume, actualIntensity } = explain(last, { week: 3, dayId: "A" }, input, defaults);
    expect(targetVolume.steps.join()).toContain("Woche 3 im Modus „Welle“, von dir festgelegt: 50 %");
    expect(actualIntensity.steps.join()).toContain("60 % des ORM");
  });

  it("eigener Verlauf einer Übung ändert die anderen nicht", () => {
    const shared: PlanInput = { ...fullPlan, blocks: [block(3)] };
    const own: PlanInput = {
      ...shared,
      exercises: shared.exercises.map((entry) =>
        entry.exercise.id === "bench-press" ? { ...entry, blocks: [wave] } : entry,
      ),
    };
    const split = (input: PlanInput) => {
      const all = generatePlan(input, defaults, createRng("abc")).flatMap((s) => s.exercises);
      const isBench = (entry: (typeof all)[number]) => entry.exerciseId === "bench-press";
      return { bench: all.filter(isBench), others: all.filter((entry) => !isBench(entry)) };
    };
    expect(split(own).others).toEqual(split(shared).others);
    // Bankdrücken kommt an zwei Tagen pro Woche vor.
    expect(split(own).bench.map((entry) => entry.drawnIntensity)).toEqual([
      0.7, 0.7, 0.85, 0.85, 0.6, 0.6,
    ]);
  });

  it("schwere und leichte Tage verschieben den Wochenwert, andere Tage bleiben gleich", () => {
    const shifted: PlanInput = {
      ...fullPlan,
      days: fullPlan.days.map((day) =>
        day.id === "A" ? { ...day, shift: { intensity: 0.05, volume: -0.1 } } : day,
      ),
    };
    const before = generatePlan(fullPlan, defaults, createRng("abc"));
    const after = generatePlan(shifted, defaults, createRng("abc"));
    after.forEach((session, index) => {
      const plain = before[index];
      if (session.dayId !== "A") return expect(session).toEqual(plain);
      session.exercises.forEach((entry, position) => {
        const base = plain?.exercises[position];
        if (!base) throw new Error("Übung fehlt");
        expect(entry.drawnIntensity).toBeCloseTo(base.drawnIntensity + 0.05, 9);
        expect(entry.targetVolumeKg).toBeCloseTo(base.targetVolumeKg * 0.9, 9);
      });
    });
    const first = after[0];
    const bench = first?.exercises[0];
    if (!first || !bench) throw new Error("Training fehlt");
    const { targetVolume, actualIntensity } = explain(bench, first, shifted, defaults);
    expect(targetVolume.steps.join()).toContain("An diesem Tag −10 %");
    expect(actualIntensity.steps).toContain("An diesem Tag +5 Prozentpunkte");
  });

  it("markiert mehr als 100 % des ORM, plant aber trotzdem", () => {
    const { planned } = benchPlan([block(1, { intensity: 1.05 }, "steady")]);
    expect(planned[0]?.loadKg).toBe(105);
    expect(planned[0]?.hints.map(({ code }) => code)).toContain("aboveOrm");
    const { planned: exact } = benchPlan([block(1, { intensity: 1 }, "steady")]);
    expect(exact[0]?.hints).toEqual([]);
  });

  it("erklärt jeden Wert mit den Formeln des jeweiligen Modus", () => {
    for (const mode of PLAN_MODES) {
      const { input, planned } = benchPlan([block(3, {}, mode.id)]);
      const last = planned[2];
      if (!last) throw new Error("Training fehlt");
      const explained = explain(last, { week: 2, dayId: "A" }, input, defaults);
      const text = JSON.stringify(explained);
      expect(text).not.toMatch(/NaN|undefined|Infinity/);
      expect(explained.targetVolume.formulaIds).toContain(mode.id === "opposing" ? "F10" : "F5");
    }
  });
});
