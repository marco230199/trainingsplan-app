import "fake-indexeddb/auto";
import Dexie from "dexie";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODE } from "../engine/modes";
import { BASE_PARAMS } from "../engine/plan/baseParams";
import { buildPlan, type PlanContext, type PlanDraft } from "../features/plan/buildPlan";
import { editWizardState } from "../features/plan/wizardState";
import { ormsForEditing } from "../features/plan/ormsForEditing";
import { readBackup } from "./backup";
import { addDays, today } from "./dates";
import { AppDatabase } from "./db";
import { mergeSessions } from "./mergeSessions";
import { createRepositories, currentOrms } from "./repositories";
import type { DatedSession } from "./schema";

/** Plan mit zwei Tagen pro Woche, der vor zwei Wochen begonnen hat. */
async function setup(dbName: string) {
  const db = new AppDatabase(dbName);
  const repos = createRepositories(db);
  const exercises = await repos.exercises.list();
  const [bench, pullUp, press] = exercises;
  if (!bench || !pullUp || !press) throw new Error("Startübungen fehlen");
  const startDate = addDays(today(), -14);
  await repos.users.addBodyweight({ date: startDate, kg: 80 });
  for (const exercise of [bench, press]) {
    await repos.orms.add({
      exerciseId: exercise.id,
      ormKg: 100,
      date: startDate,
      origin: "tested",
      bodyLoadKg: 0,
    });
  }
  const weekday = (new Date(`${startDate}T00:00:00Z`).getUTCDay() + 6) % 7;
  const draft: PlanDraft = {
    name: "Plan",
    startDate,
    blocks: [
      { key: "1", modeId: DEFAULT_MODE.id, weeks: 6, params: DEFAULT_MODE.defaults, custom: null },
    ],
    schedule: "fixed",
    progression: "week",
    exerciseBlocks: {},
    dayShifts: null,
    days: [
      { id: "a", name: "Tag A", weekdays: [weekday], exerciseIds: [bench.id, pullUp.id] },
      { id: "b", name: "Tag B", weekdays: [(weekday + 3) % 7], exerciseIds: [press.id] },
    ],
    volumes: {},
    params: { ...BASE_PARAMS.defaults },
    seed: "seed",
  };
  const context: PlanContext = {
    exercises,
    ormByExercise: new Map([
      [bench.id, 100],
      [pullUp.id, 110],
      [press.id, 100],
    ]),
    bodyweightKg: 80,
  };
  const { plan, sessions } = buildPlan(draft, context);
  const planId = await repos.plans.create(plan, sessions);
  return { db, repos, bench, pullUp, press, draft, context, planId };
}

const first = <T>(items: T[]): T => {
  const item = items[0];
  if (item === undefined) throw new Error("Liste ist leer");
  return item;
};

describe("Training eintragen", () => {
  it("füllt Sollwerte vor und übersteht das Schließen mitten im Training", async () => {
    const { db, repos, bench, pullUp, planId } = await setup("track");
    const planned = first(await repos.plans.sessions(planId));
    await repos.users.addBodyweight({ date: today(), kg: 82 });
    const id = await repos.trainings.startPlanned(planned.id, today());
    expect(await repos.trainings.startPlanned(planned.id, today())).toBe(id);

    const sets = await repos.trainings.sets(id);
    const benchSets = sets.filter((set) => set.exerciseId === bench.id);
    expect(benchSets.map((set) => set.reps)).toEqual(planned.exercises[0]?.repsPerSet);
    expect(benchSets.every((set) => set.ormKg === planned.exercises[0]?.ormKg)).toBe(true);
    const pullUpSet = first(sets.filter((set) => set.exerciseId === pullUp.id));
    expect(pullUpSet.bodyLoadKg).toBe(82);
    expect(pullUpSet.loadKg).toBe(82 + (pullUpSet.externalLoadKg ?? 0));

    const done = first(benchSets);
    await repos.trainings.updateSet(done.id, { externalLoadKg: 72.5, reps: 8, rir: 1 });
    await repos.trainings.updateSet(done.id, { status: "done" });
    db.close();

    const reopened = createRepositories(new AppDatabase("track"));
    const saved = await reopened.trainings.sets(id);
    expect(saved.find((set) => set.id === done.id)).toMatchObject({
      externalLoadKg: 72.5,
      loadKg: 72.5,
      reps: 8,
      rir: 1,
      status: "done",
    });
    expect((await reopened.trainings.get(id))?.finishedAt).toBeNull();

    await reopened.trainings.finish(id);
    const finished = await reopened.trainings.sets(id);
    expect(finished.filter((set) => set.status === "skipped")).toHaveLength(sets.length - 1);
  });

  it("erlaubt freie Trainings und reiht Aufwärmsätze vorn ein", async () => {
    const { repos, bench, pullUp } = await setup("free");
    const id = await repos.trainings.startFree(today());
    await repos.trainings.addExercise(id, bench.id);
    await repos.trainings.addExercise(id, bench.id);
    const work = first(await repos.trainings.sets(id));
    expect(work.ormKg).toBe(100);
    await repos.trainings.updateSet(work.id, { externalLoadKg: 60, reps: 12 });
    await repos.trainings.addSet(id, bench.id, false);
    const warmupA = await repos.trainings.addSet(id, bench.id, true);
    const warmupB = await repos.trainings.addSet(id, bench.id, true);
    const sets = await repos.trainings.sets(id);
    expect(sets.map((set) => set.id).slice(0, 3)).toEqual([warmupA, warmupB, work.id]);
    expect(sets[3]).toMatchObject({ externalLoadKg: 60, reps: 12, status: "open" });

    // Ohne ORM bleibt es leer und wird beim Beenden ergänzt, falls inzwischen eines eingetragen ist.
    await repos.trainings.addExercise(id, pullUp.id);
    const pullUpOrm = async () =>
      (await repos.trainings.sets(id)).find((set) => set.exerciseId === pullUp.id)?.ormKg;
    expect(await pullUpOrm()).toBeNull();
    await repos.orms.add({
      exerciseId: pullUp.id,
      ormKg: 110,
      date: today(),
      origin: "tested",
      bodyLoadKg: 80,
    });
    await repos.trainings.finish(id);
    expect(await pullUpOrm()).toBe(110);
  });
});

describe("Einfaches Tracking", () => {
  it("erledigt mit einer Bewertung alle Sätze und nimmt nur diese zurück", async () => {
    const { repos, bench, pullUp, planId } = await setup("simple");
    const planned = first(await repos.plans.sessions(planId));
    const id = await repos.trainings.startPlanned(planned.id, today());
    const benchSets = async () =>
      (await repos.trainings.sets(id)).filter((set) => set.exerciseId === bench.id);
    const before = await benchSets();
    const precise = first(before);
    await repos.trainings.updateSet(precise.id, { reps: 5, status: "done" });
    const warmupId = await repos.trainings.addSet(id, bench.id, true);

    await repos.trainings.rateExercise(id, bench.id, "hard");
    await repos.trainings.rateExercise(id, bench.id, "right");
    const rated = (await benchSets()).filter((set) => set.id !== warmupId);
    expect(rated.every((set) => set.status === "done")).toBe(true);
    expect(rated.map((set) => set.reps)).toEqual([5, ...before.slice(1).map((set) => set.reps)]);
    expect((await benchSets()).find((set) => set.id === warmupId)?.status).toBe("open");
    expect((await repos.trainings.get(id))?.feedback).toEqual([
      {
        exerciseId: bench.id,
        feeling: "right",
        completedSetIds: before.slice(1).map((set) => set.id),
      },
    ]);
    // Andere Übungen bleiben offen.
    const others = (await repos.trainings.sets(id)).filter((set) => set.exerciseId === pullUp.id);
    expect(others.every((set) => set.status === "open")).toBe(true);

    const check = readBackup(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"));
    expect(check.ok && check.backup.loggedSessions[0]?.feedback).toHaveLength(1);
    expect(await repos.backup.exportCsv()).toContain(";genau richtig");

    await repos.trainings.rateExercise(id, bench.id, null);
    const undone = (await benchSets()).filter((set) => set.status === "done");
    expect(undone.map((set) => set.id)).toEqual([precise.id]);
    expect((await repos.trainings.get(id))?.feedback).toEqual([]);
  });

  it("lässt sich nach dem Beenden nachtragen und zurücknehmen", async () => {
    const { repos, bench, planId } = await setup("simple-late");
    const planned = first(await repos.plans.sessions(planId));
    const id = await repos.trainings.startPlanned(planned.id, today());
    await repos.trainings.finish(id);
    const statuses = async () =>
      new Set(
        (await repos.trainings.sets(id))
          .filter((set) => set.exerciseId === bench.id)
          .map((set) => set.status),
      );
    await repos.trainings.rateExercise(id, bench.id, "easy");
    expect(await statuses()).toEqual(new Set(["done"]));
    await repos.trainings.rateExercise(id, bench.id, null);
    expect(await statuses()).toEqual(new Set(["skipped"]));
  });

  it("erledigt keine Sätze ohne Werte und vergisst entfernte Übungen", async () => {
    const { repos, bench } = await setup("simple-free");
    const id = await repos.trainings.startFree(today());
    await repos.trainings.addExercise(id, bench.id);
    await repos.trainings.rateExercise(id, bench.id, "easy");
    expect(first(await repos.trainings.sets(id)).status).toBe("open");
    await repos.trainings.removeExercise(id, bench.id);
    expect((await repos.trainings.get(id))?.feedback).toEqual([]);
  });
});

describe("Plan ändern", () => {
  it("lässt absolvierte und vergangene Trainings unverändert", async () => {
    const { repos, bench, press, draft, context, planId } = await setup("revise");
    const before = await repos.plans.sessions(planId);
    const upcoming = before.filter(({ date }) => date !== null && date >= today());
    const started = upcoming[1];
    if (!started) throw new Error("Zu wenige Trainings");
    await repos.trainings.startPlanned(started.id, today());

    const changed: PlanDraft = {
      ...draft,
      blocks: draft.blocks.map((block) => ({ ...block, weeks: 5 })),
      params: { ...draft.params, minSets: 5 },
      days: draft.days.map((day) => ({ ...day, exerciseIds: [press.id, bench.id] })),
    };
    const built = buildPlan(changed, context);
    await repos.plans.revise(planId, built.plan, built.revision, built.sessions);

    const after = await repos.plans.sessions(planId);
    const untouched = before.filter((s) => (s.date ?? "") < today() || s.id === started.id);
    expect(untouched.length).toBeGreaterThan(1);
    for (const session of untouched) expect(after).toContainEqual(session);
    const recalculated = after.filter((session) => session.revision === 1);
    expect(recalculated).toHaveLength(10 - untouched.length);
    expect(recalculated.every(({ date }) => date !== null && date >= today())).toBe(true);
    expect(recalculated.every((s) => s.exercises.every((e) => e.repsPerSet.length >= 5))).toBe(
      true,
    );
    expect((await repos.plans.get(planId))?.revisions).toHaveLength(2);

    // Löschen des Plans erhält das eingetragene Training.
    await repos.plans.remove(planId);
    const trainings = await repos.trainings.list();
    expect(trainings).toHaveLength(1);
    expect(trainings[0]?.plannedSessionId).toBeNull();
  });

  it("rechnet ein neues ORM auf den Planbeginn zurück", async () => {
    const { repos, exercises, bench, planId } = await setup("orm").then(async (s) => ({
      ...s,
      exercises: await s.repos.exercises.list(),
    }));
    await repos.orms.add({
      exerciseId: bench.id,
      ormKg: 110,
      date: today(),
      origin: "tested",
      bodyLoadKg: 0,
    });
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    const latest = currentOrms(await repos.orms.list());
    const { params } = editWizardState(plan).draft;
    const keep = ormsForEditing(plan, exercises, latest, params, []);
    expect(keep.startOrms.get(bench.id)).toBe(100);
    expect([...keep.updates.keys()]).toEqual([bench.id]);
    expect(keep.updates.get(bench.id)?.forecastKg).toBeCloseTo(101.22, 2);
    const use = ormsForEditing(plan, exercises, latest, params, [bench.id]);
    expect(use.startOrms.get(bench.id)).toBeCloseTo(110 / 1.01223, 2);
  });
});

describe("Trainingstag mehrmals pro Woche", () => {
  it("plant jeden Termin eigens und lässt bestehende Auslosungen stehen", async () => {
    const { draft, context } = await setup("frequency");
    const single = buildPlan(draft, context).sessions;
    const [dayA, dayB] = draft.days;
    if (!dayA || !dayB) throw new Error("Tage fehlen");
    const twice = { ...dayA, weekdays: [...dayA.weekdays, ((dayA.weekdays[0] ?? 0) + 2) % 7] };
    const { sessions } = buildPlan({ ...draft, days: [twice, dayB] }, context);
    expect(sessions).toHaveLength(6 * 3);
    for (const session of single) expect(sessions).toContainEqual(session);
    const intensities = (dayId: string) =>
      sessions
        .filter((session) => session.dayId === dayId)
        .flatMap((session) => session.exercises.map((exercise) => exercise.drawnIntensity));
    expect(intensities("a#2")).toHaveLength(12);
    expect(intensities("a#2")).not.toEqual(intensities("a"));
  });

  it("ergänzt beim Ändern nur fehlende Termine der laufenden Woche", () => {
    const generatedOn = (dayId: string, date: string): DatedSession => ({
      week: 0,
      dayId,
      date,
      exercises: [],
      hints: [],
    });
    const base = { userId: "", createdAt: "", updatedAt: "", planId: "p", revision: 0 };
    const monday = { ...base, ...generatedOn("a", "2027-01-04"), id: "done" };
    const datesFor = (...dates: string[]) =>
      mergeSessions(
        [monday],
        new Set(["done"]),
        dates.map((date, index) => generatedOn(index === 0 ? "a" : `a#${index + 1}`, date)),
        "2027-01-05",
      ).added.map((session) => session.date);
    expect(datesFor("2027-01-08")).toEqual([]);
    expect(datesFor("2027-01-04", "2027-01-07")).toEqual(["2027-01-07"]);
    expect(datesFor("2027-01-07", "2027-01-08")).toEqual(["2027-01-08"]);
    expect(datesFor("2027-01-07", "2027-01-08", "2027-01-04")).toEqual(["2027-01-07", "2027-01-08"]);
  });
});

describe("Sicherung", () => {
  it("liest Sicherungen aus den Datenversionen 2 und 3", async () => {
    const { repos, draft } = await setup("backup-v2");
    const data = JSON.parse(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"));
    const current = structuredClone(data.plans);
    delete data.customModes;
    const [plan] = data.plans;
    const [revision] = plan.revisions;
    const [block] = revision.input.blocks;
    // Aufbau vor Version 4: ein Modus je Plan, alle Werte in einer Liste.
    plan.modeId = block.modeId;
    revision.params = { ...revision.params, ...block.params };
    delete revision.params.startVolumeShare;
    delete revision.params.maxIntensityRise;
    delete revision.params.maxVolumeRise;
    delete revision.params.riseComparisonWeeks;
    revision.input.weeks = block.weeks;
    delete revision.input.blocks;
    data.settings[0].paramOverrides = {
      "progressive-overload": { minSets: 4, intensityMax: 0.85 },
    };
    data.dataVersion = 3;
    const read = () => {
      const check = readBackup(JSON.stringify(data));
      if (!check.ok) throw new Error(check.message);
      expect(check.backup.plans).toEqual(current);
      expect(check.backup.settings[0]?.paramOverrides).toEqual({
        base: { minSets: 4 },
        "progressive-overload": { intensityMax: 0.85 },
      });
    };
    read();

    // Aufbau vor Version 3: genau ein Wochentag je Trainingstag.
    data.dataVersion = 2;
    for (const day of revision.days) {
      day.weekday = day.weekdays[0];
      delete day.weekdays;
    }
    read();
    expect(current[0].revisions[0].days).toEqual(draft.days);
  });


  it("liest Sicherungen aus Datenversion 4", async () => {
    const { repos } = await setup("backup-v4");
    const data = JSON.parse(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"));
    const current = structuredClone(data);
    delete data.customModes;
    delete data.plans[0].revisions[0].params.riseComparisonWeeks;
    data.dataVersion = 4;
    expect(readBackup(JSON.stringify(data))).toEqual({ ok: true, backup: current });
  });

  it("stellt nach dem Leeren der Datenbank alles wieder her", async () => {
    const { db, repos, bench, planId } = await setup("backup");
    const planned = first(await repos.plans.sessions(planId));
    const id = await repos.trainings.startPlanned(planned.id, today());
    await repos.trainings.updateSet(first(await repos.trainings.sets(id)).id, { status: "done" });
    await repos.exercises.update(bench.id, { yearlyOrmGain: 0.05 });
    await repos.customModes.add({ name: "Welle", weeks: [{ intensity: 0.7, volumeShare: 1 }] });
    const json = await repos.backup.exportJson("2027-01-01T00:00:00.000Z");
    const dump = async () =>
      Object.fromEntries(
        await Promise.all(db.tables.map(async (table) => [table.name, await table.toArray()])),
      );
    await repos.settings.update({ lastBackupAt: "2027-01-01T00:00:00.000Z" });
    const before = await dump();

    await db.delete();
    const emptyDb = new AppDatabase("backup");
    const check = readBackup(json);
    if (!check.ok) throw new Error(check.message);
    await createRepositories(emptyDb).backup.restore(check.backup);
    await db.open();
    const after = await dump();
    // Nur der Änderungszeitpunkt der Einstellungen darf abweichen, weil der Export ihn danach setzt.
    const updatedAt = expect.any(String);
    expect(after).toEqual({
      ...before,
      settings: before.settings?.map((entry: object) => ({ ...entry, updatedAt })),
    });
    expect(after.loggedSets?.length).toBeGreaterThan(0);
  });

  it("lehnt beschädigte Dateien mit einer Begründung ab", async () => {
    const { repos } = await setup("broken");
    const json = await repos.backup.exportJson("2027-01-01T00:00:00.000Z");
    const change = (edit: (data: Record<string, unknown[]>) => void) => {
      const data = JSON.parse(json);
      edit(data);
      return readBackup(JSON.stringify(data));
    };
    expect(readBackup("kein json")).toMatchObject({ ok: false });
    expect(readBackup("null")).toMatchObject({ ok: false });
    expect(readBackup('{"app":"andere"}')).toMatchObject({ ok: false });
    expect(change((data) => (data.exercises = []))).toMatchObject({
      message: expect.stringContaining("fehlende Übung"),
    });
    expect(change((data) => (data.plans = []))).toMatchObject({
      message: expect.stringContaining("passt zu keinem Plan"),
    });
    expect(change(() => undefined)).toMatchObject({ ok: true });
  });

  it("schreibt die Sätze als CSV mit Dezimalkomma", async () => {
    const { repos, bench } = await setup("csv");
    const id = await repos.trainings.startFree("2027-01-05");
    await repos.trainings.update(id, { name: 'Test; "A"' });
    await repos.trainings.addExercise(id, bench.id);
    const set = first(await repos.trainings.sets(id));
    await repos.trainings.updateSet(set.id, { externalLoadKg: 72.5, reps: 8, status: "done" });
    const lines = (await repos.backup.exportCsv()).split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2027-01-05;"Test; ""A""";Bankdrücken;1;erledigt;nein;72,5;72,5;8;;100;');
  });
});

describe("Migration von Version 1", () => {
  it("übernimmt Pläne aus Phase 2 als erste Fassung", async () => {
    const old = new Dexie("migration");
    old.version(1).stores({
      users: "id",
      settings: "id, userId",
      exercises: "id, userId",
      ormEntries: "id, userId, exerciseId",
      plans: "id, userId",
      plannedSessions: "id, userId, planId",
    });
    const input = { weeks: 1, bodyweightKg: 80, days: [], exercises: [] };
    await old.table("settings").add({ id: "s", paramOverrides: {} });
    await old.table("plans").add({
      id: "p",
      name: "Alt",
      createdAt: "2026-12-29",
      modeId: "progressive-overload",
      params: { minSets: 3, intensityMin: 0.7 },
      seed: "x",
      engineVersion: "1.1.0",
      days: [{ id: "a", name: "Tag A", weekday: 2, exerciseIds: [] }],
      input,
    });
    await old.table("plannedSessions").add({ id: "t", planId: "p", week: 0, date: "2027-01-01" });
    old.close();

    const db = new AppDatabase("migration");
    expect(await db.plans.get("p")).toEqual({
      id: "p",
      name: "Alt",
      createdAt: "2026-12-29",
      revisions: [
        {
          createdAt: "2026-12-29",
          params: {
            minSets: 3,
            maxIntensityRise: 0.1,
            maxVolumeRise: 0.2,
            riseComparisonWeeks: 2,
          },
          seed: "x",
          engineVersion: "1.1.0",
          days: [{ id: "a", name: "Tag A", weekdays: [2], exerciseIds: [] }],
          input: {
            bodyweightKg: 80,
            days: [],
            exercises: [],
            blocks: [
              {
                modeId: "progressive-overload",
                weeks: 1,
                params: { startVolumeShare: 1, intensityMin: 0.7 },
              },
            ],
          },
        },
      ],
    });
    expect((await db.plannedSessions.get("t"))?.revision).toBe(0);
    expect(await db.settings.get("s")).toMatchObject({
      lastBackupAt: null,
      backupReminderDays: 14,
    });
  });
});
