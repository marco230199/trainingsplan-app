import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { AppDatabase } from "../../data/db";
import { createRepositories, currentOrms, latestBodyweight } from "../../data/repositories";
import { DEFAULT_MODE } from "../../engine/modes";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { readBackup } from "../../data/backup";
import { fillWeeks, toWeekValues } from "../modes/weekDraft";
import { blockFromMode, newBlock, toCustomBlock } from "./blockDraft";
import { buildPlan, findProblems, type PlanContext, type PlanDraft } from "./buildPlan";
import { editWizardState } from "./wizardState";

async function setup(dbName: string) {
  const db = new AppDatabase(dbName);
  const repos = createRepositories(db);
  const exercises = await repos.exercises.list();
  const ids = exercises.map((exercise) => exercise.id);
  const draft: PlanDraft = {
    name: "Test",
    startDate: "2027-01-04",
    blocks: [
      { key: "1", modeId: DEFAULT_MODE.id, weeks: 8, params: DEFAULT_MODE.defaults, custom: null },
    ],
    schedule: "fixed",
    progression: "week",
    exerciseBlocks: {},
    dayShifts: null,
    days: [
      { id: "c", name: "Tag C", weekdays: [4], exerciseIds: ids.slice(6, 9) },
      { id: "a", name: "Tag A", weekdays: [0], exerciseIds: ids.slice(0, 3) },
      { id: "b", name: "Tag B", weekdays: [2], exerciseIds: ids.slice(3, 6) },
    ],
    volumes: {},
    params: { ...BASE_PARAMS.defaults },
    seed: "seed",
  };
  const context: PlanContext = {
    exercises,
    ormByExercise: new Map(ids.map((id) => [id, 110])),
    bodyweightKg: 80,
  };
  return { db, repos, exercises, draft, context };
}

describe("Plan erstellen und speichern", () => {
  it("bleibt nach dem Schließen und Öffnen der Datenbank unverändert", async () => {
    const { db, repos, exercises, draft, context } = await setup("reload");
    expect(exercises).toHaveLength(9);
    expect(findProblems(draft, context)).toEqual({
      schedule: [],
      course: [],
      exercises: [],
      params: [],
    });

    const built = buildPlan(draft, context);
    const planId = await repos.plans.create(built.plan, built.sessions);
    db.close();

    const reopened = createRepositories(new AppDatabase("reload"));
    expect(await reopened.exercises.list()).toEqual(exercises);
    expect(await reopened.plans.get(planId)).toMatchObject(built.plan);
    const sessions = await reopened.plans.sessions(planId);
    expect(sessions).toHaveLength(24);
    expect(sessions).toMatchObject(built.sessions);
    expect(sessions.slice(0, 3).map((session) => session.date)).toEqual([
      "2027-01-04",
      "2027-01-06",
      "2027-01-08",
    ]);

    // Aus dem gespeicherten Plan lässt sich exakt dasselbe neu berechnen.
    const again = buildPlan(draft, context);
    expect(again.sessions).toEqual(built.sessions);
    expect(again.revision.input).toEqual(built.revision.input);

    await reopened.plans.remove(planId);
    expect(await reopened.plans.sessions(planId)).toEqual([]);
  });

  it("meldet fehlende Angaben", async () => {
    const { draft, context } = await setup("problems");
    const problems = findProblems(
      {
        ...draft,
        blocks: draft.blocks.map((block) => ({
          ...block,
          weeks: 2.5,
          params: { ...block.params, intensityStep: null, intensityMin: 0.95 },
        })),
        days: [...draft.days, { id: "d", name: "Tag D", weekdays: [6], exerciseIds: [] }],
        params: { ...draft.params, minSets: 0 },
      },
      { ...context, ormByExercise: new Map(), bodyweightKg: null },
    );
    expect(problems.schedule).toHaveLength(1);
    expect(problems.exercises).toHaveLength(10);
    expect(problems.params).toEqual(["„Mindestzahl an Sätzen“ braucht einen gültigen Wert."]);
    expect(problems.course).toContain("Gib die Dauer als ganze Zahl ab 1 Woche an.");
    expect(problems.course).toContain("„Raster der Intensität“ braucht einen gültigen Wert.");
  });
});

describe("Eigene Modi", () => {
  it("speichert Plan mit eigenem Modus und eigenem Übungsverlauf als unabhängige Kopie", async () => {
    const { repos, exercises, draft, context } = await setup("custom");
    const settings = await repos.settings.current();
    const weeks = fillWeeks({
      weeks: 8,
      intensityStart: 0.7,
      intensityEnd: 0.84,
      volumeStart: 1,
      volumeEnd: 0.65,
    });
    const values = toWeekValues(weeks);
    expect(values?.map((week) => week.intensity)).toEqual([
      0.7, 0.72, 0.74, 0.76, 0.78, 0.8, 0.82, 0.84,
    ]);
    const modeId = await repos.customModes.add({ name: "Meiner", weeks: values ?? [] });
    const mode = await repos.customModes.get(modeId);
    const firstId = exercises[0]?.id ?? "";
    if (!mode) throw new Error("Modus fehlt");
    const custom: PlanDraft = {
      ...draft,
      blocks: [blockFromMode(mode)],
      exerciseBlocks: { [firstId]: [newBlock(settings, "steady", 8)] },
    };
    expect(findProblems(custom, context).course).toEqual([]);
    const built = buildPlan(custom, context);
    const planId = await repos.plans.create(built.plan, built.sessions);
    const backup = readBackup(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"));
    expect(backup).toMatchObject({ ok: true });

    await repos.customModes.update(modeId, { name: "Neu", weeks: [{ intensity: 1, volumeShare: 1 }] });
    await repos.customModes.remove(modeId);
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    // Wieder zum Bearbeiten geöffnet, ergibt der Plan dieselben Trainings.
    const reopened = editWizardState(plan).draft;
    expect(buildPlan(reopened, context).sessions).toEqual(built.sessions);

    // Ist der eigene Verlauf kürzer als der Plan, fehlt der Übung etwas.
    const short = { ...custom, exerciseBlocks: { [firstId]: [newBlock(settings, "steady", 5)] } };
    expect(findProblems(short, context).course).toHaveLength(1);
    // Beginnt „Eigener Verlauf“ aus einem Modus, gelten dessen Werte weiter.
    const copy = toCustomBlock(newBlock(settings, "opposing", 3), settings);
    expect(copy.custom?.weeks).toMatchObject([
      { intensity: 0.65, volumeShare: 1 },
      { intensity: 0.75, volumeShare: 0.85 },
      { intensity: 0.85, volumeShare: 0.7 },
    ]);
  });
});

describe("Schwere und leichte Tage", () => {
  it("gelten je Wochentag und überstehen Speichern, Sicherung und Bearbeiten", async () => {
    const { repos, draft, context } = await setup("shifts");
    const days = draft.days.map((day) => (day.id === "a" ? { ...day, weekdays: [0, 3] } : day));
    const heavy = { intensity: 0.05, volume: -0.1 };
    const light = { intensity: -0.05, volume: 0.1 };
    const shifted: PlanDraft = {
      ...draft,
      days,
      // Der Dienstag gehört nicht mehr zum Plan und darf keine Spuren hinterlassen.
      dayShifts: { "a/0": heavy, "a/3": light, "a/1": heavy, "b/2": { intensity: 0, volume: 0 } },
    };
    expect(findProblems(shifted, context).course).toEqual([]);
    const built = buildPlan(shifted, context);
    expect(built.revision.input.days.map(({ id, shift }) => [id, shift])).toEqual([
      ["a", heavy],
      ["b", undefined],
      ["a#2", light],
      ["c", undefined],
    ]);
    const planId = await repos.plans.create(built.plan, built.sessions);
    const json = await repos.backup.exportJson("2027-01-01T00:00:00.000Z");
    expect(readBackup(json)).toMatchObject({ ok: true });
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    const reopened = editWizardState(plan).draft;
    expect(buildPlan(reopened, context).sessions).toEqual(built.sessions);

    // Ausgeschaltet gilt wieder genau der Plan ohne Abweichungen.
    const off = buildPlan({ ...reopened, dayShifts: null }, context);
    expect(off.sessions).toEqual(buildPlan({ ...draft, days }, context).sessions);
    expect(off.revision.days).toEqual(days);
  });

  it("meldet nur Unmögliches", async () => {
    const { draft, context } = await setup("shift-problems");
    const problems = (intensity: number | null, volume: number | null) =>
      findProblems({ ...draft, dayShifts: { "a/0": { intensity, volume } } }, context).course;
    expect(problems(0.4, 3)).toEqual([]);
    expect(problems(null, 0)).toHaveLength(1);
    expect(problems(-0.7, 0)).toHaveLength(1);
    expect(problems(0, -1)).toHaveLength(1);
  });
});

describe("Verlauf und Einstellungen", () => {
  it("nimmt das neueste ORM und Körpergewicht und behält alte Werte", async () => {
    const { repos, exercises } = await setup("history");
    const exerciseId = exercises[0]?.id ?? "";
    const common = { exerciseId, origin: "tested", bodyLoadKg: 0 } as const;
    await repos.orms.add({ ...common, ormKg: 105, date: "2027-02-01" });
    await repos.orms.add({ ...common, ormKg: 100, date: "2027-01-01" });
    const entries = await repos.orms.list();
    expect(entries).toHaveLength(2);
    expect(currentOrms(entries).get(exerciseId)?.ormKg).toBe(105);
    expect(currentOrms(entries, "2027-01-15").get(exerciseId)?.ormKg).toBe(100);

    await repos.users.addBodyweight({ date: "2027-02-01", kg: 81 });
    await repos.users.addBodyweight({ date: "2027-01-01", kg: 80 });
    expect(latestBodyweight(await repos.users.current())).toBe(81);
  });

  it("speichert nur geänderte Parameter", async () => {
    const { repos } = await setup("settings");
    const { id, defaults } = BASE_PARAMS;
    await repos.settings.setParams(id, defaults, { ...defaults, minSets: 4 });
    expect((await repos.settings.current()).paramOverrides[id]).toEqual({ minSets: 4 });
    await repos.settings.setParams(id, defaults, defaults);
    expect((await repos.settings.current()).paramOverrides[id]).toEqual({});
  });
});
