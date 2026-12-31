import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { BASE_PARAMS } from "../engine/plan/baseParams";
import { explain } from "../engine/plan/explain";
import type { PlannedExercise } from "../engine/types";
import { newBlock, type BlockDraft } from "../features/plan/blockDraft";
import { buildPlan, findProblems, type PlanContext, type PlanDraft } from "../features/plan/buildPlan";
import { ormsForEditing } from "../features/plan/ormsForEditing";
import { targetMessages } from "../features/plan/courseText";
import { editWizardState } from "../features/plan/wizardState";
import { readBackup } from "./backup";
import { addDays, today, weekdayOf } from "./dates";
import { AppDatabase } from "./db";
import { currentSessions, NO_TRAININGS, progressBefore } from "./progress";
import { createRepositories, currentOrms } from "./repositories";
import type { PlannedSessionRecord } from "./schema";

const WEEKS = 8;

/** Bankdrücken zweimal pro Woche an Tag A, Squat einmal an Tag B. Beide mit 100 kg ORM. */
async function setup(
  modeId: string,
  { schedule = "free", block = {}, startDate = today() }: {
    schedule?: PlanDraft["schedule"];
    block?: Partial<BlockDraft>;
    startDate?: string;
  } = {},
) {
  const repos = createRepositories(new AppDatabase(crypto.randomUUID()));
  const settings = await repos.settings.current();
  const exercises = await repos.exercises.list();
  const bench = exercises.find(({ name }) => name === "Bankdrücken");
  const squat = exercises.find(({ name }) => name === "Squat");
  if (!bench || !squat) throw new Error("Startübungen fehlen");
  const weekday = weekdayOf(startDate);
  const draft: PlanDraft = {
    name: "Plan",
    startDate,
    schedule,
    progression: "training",
    blocks: [{ ...newBlock(settings, modeId, WEEKS), ...block }],
    exerciseBlocks: {},
    dayShifts: null,
    days: [
      { id: "a", name: "A", weekdays: [weekday, (weekday + 3) % 7], exerciseIds: [bench.id] },
      { id: "b", name: "B", weekdays: [(weekday + 1) % 7], exerciseIds: [squat.id] },
    ],
    volumes: {},
    params: { ...BASE_PARAMS.defaults },
    seed: "seed",
  };
  const context: PlanContext = {
    exercises,
    ormByExercise: new Map([
      [bench.id, 100],
      [squat.id, 100],
    ]),
    bodyweightKg: 80,
  };
  const built = buildPlan(draft, context);
  const planId = await repos.plans.create(built.plan, built.sessions);
  const isOpen = async () => {
    const started = new Set((await repos.trainings.list()).map((t) => t.plannedSessionId));
    return (await repos.plans.sessions(planId)).filter((s) => !started.has(s.id) && !s.skipped);
  };
  const benchOf = (session: PlannedSessionRecord | undefined): PlannedExercise => {
    const planned = session?.exercises.find(({ exerciseId }) => exerciseId === bench.id);
    if (!planned) throw new Error("Bankdrücken fehlt");
    return planned;
  };
  const openBench = async () =>
    (await isOpen()).filter((s) => s.exercises.some(({ exerciseId }) => exerciseId === bench.id));
  /** Startet das nächste offene Training mit Bankdrücken und beendet es. */
  const train = async (date = today(), isDone = true) => {
    const session = (await openBench())[0];
    if (!session) throw new Error("Kein Training offen");
    const id = await repos.trainings.startPlanned(session.id, date);
    if (isDone) await repos.trainings.rateExercise(id, bench.id, "right");
    await repos.trainings.finish(id);
    return id;
  };
  return { repos, exercises, bench, squat, draft, context, built, planId, isOpen, openBench, benchOf, train };
}

describe("Steigerung von Training zu Training", () => {
  it("verteilt die Wochenrate auf die Trainings jeder Übung", async () => {
    const { repos, planId, benchOf, openBench, squat } = await setup("steady");
    const sessions = await repos.plans.sessions(planId);
    // Freie Tage: erst jeder Tag einmal, dann die Wiederholung. Noch kein Datum.
    expect(sessions.slice(0, 4).map(({ dayId }) => dayId)).toEqual(["a", "b", "a#2", "a"]);
    expect(sessions.every(({ date }) => date === null)).toBe(true);
    const volumes = (await openBench()).map((s) => benchOf(s).targetVolumeKg);
    expect(volumes).toHaveLength(16);
    volumes.forEach((volume, index) =>
      expect(volume).toBeCloseTo(2025 * 1.025 ** (index / 2), 6),
    );
    // Squat kommt nur einmal pro Woche vor und steigt je Training um die ganze Wochenrate.
    const squats = sessions.flatMap(({ exercises }) =>
      exercises.filter(({ exerciseId }) => exerciseId === squat.id),
    );
    expect((squats[1]?.targetVolumeKg ?? 0) / (squats[0]?.targetVolumeKg ?? 1)).toBeCloseTo(1.025);
  });

  it("Gegenläufig erreicht beim letzten Training genau den Endwert", async () => {
    const { openBench, benchOf } = await setup("opposing");
    const intensities = (await openBench()).map((s) => benchOf(s).drawnIntensity);
    expect(intensities[0]).toBe(0.65);
    expect(intensities.at(-1)).toBe(0.85);
    expect((intensities[1] ?? 0) - 0.65).toBeCloseTo(0.2 / 15, 6);
  });

  it("Vorschau und gespeicherter Plan stimmen überein", async () => {
    for (const schedule of ["free", "fixed"] as const) {
      const { built, repos, planId } = await setup("progressive-overload", { schedule });
      const preview = currentSessions(
        built.plan,
        built.sessions.map((session) => ({ ...session, revision: 0 })),
        NO_TRAININGS,
        today(),
      );
      expect(preview).toEqual(built.sessions.map((session) => ({ ...session, revision: 0 })));
      expect(await repos.plans.sessions(planId)).toMatchObject(preview);
    }
  });

  it("speichert beim Start Datum und Werte und zählt nur Absolviertes", async () => {
    const { repos, planId, openBench, benchOf, train, bench } = await setup("steady");
    const planned = (await openBench()).map(benchOf);
    const id = await train();
    const first = (await repos.plans.sessions(planId))[0];
    expect(first?.date).toBe(today());
    expect(benchOf(first)).toEqual(planned[0]);
    expect((await openBench()).map(benchOf)).toEqual(planned.slice(1));

    // Begonnen, aber keinen Satz gemacht: Der Plan geht weiter, der Fortschritt nicht.
    await train(today(), false);
    const next = benchOf((await openBench())[0]);
    expect(next.point).toEqual({ position: 1, progress: 0.5 });
    expect(next.ormKg).toBe(planned[1]?.ormKg);
    expect(next.targetVolumeKg).toBe(planned[1]?.targetVolumeKg);

    // Ein geändertes Datum gilt auch im Plan. Nach dem Löschen ist das Training wieder offen.
    await repos.trainings.update(id, { date: addDays(today(), -2) });
    expect((await repos.plans.sessions(planId))[0]?.date).toBe(addDays(today(), -2));
    await repos.trainings.remove(id);
    expect((await openBench())[0]?.date).toBeNull();
    expect(bench.id).toBe(next.exerciseId);
  });

  it("lässt sich in anderer Reihenfolge trainieren und überspringen", async () => {
    const { repos, planId, isOpen, openBench, benchOf } = await setup("opposing");
    const second = (await openBench())[1];
    const first = (await openBench())[0];
    if (!first || !second) throw new Error("Trainings fehlen");
    // Es zählt, das wievielte Training der Übung es ist, nicht welches man auswählt.
    await repos.trainings.startPlanned(second.id, today());
    expect(benchOf((await repos.plans.sessions(planId)).find(({ id }) => id === second.id)).drawnIntensity).toBe(0.65);

    await repos.plans.skip(first.id);
    const next = benchOf((await openBench())[0]);
    expect(next.point).toEqual({ position: 1, progress: 0.5 });
    expect((await isOpen()).map(({ id }) => id)).not.toContain(first.id);
    expect(readBackup(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"))).toMatchObject({ ok: true });
    await repos.plans.unskip(first.id);
    expect(benchOf((await openBench())[0]).point).toEqual({ position: 0.5, progress: 0.5 });
  });

  it("feste Wochentage: Intensität folgt dem Plan, ORM und Volumen warten auf Trainings", async () => {
    const startDate = addDays(today(), -14);
    const missed = await setup("opposing", { schedule: "fixed", startDate });
    const upcoming = (await missed.openBench()).filter(({ date }) => (date ?? "") >= today());
    const next = missed.benchOf(upcoming[0]);
    expect(next.point).toEqual({ position: 2, progress: 0 });
    expect(next.ormKg).toBe(100);
    expect(next.drawnIntensity).toBeCloseTo(0.65 + (0.2 * 4) / 15, 6);
    // Sinkendes Volumen folgt der Intensität.
    expect(next.targetVolumeKg).toBeCloseTo(2025 * (1 - (0.3 * 4) / 15), 6);
    expect(missed.benchOf(upcoming.at(-1)).drawnIntensity).toBe(0.85);

    const rising = await setup("steady", { schedule: "fixed", startDate });
    const held = (await rising.openBench()).find(({ date }) => (date ?? "") >= today());
    if (!held) throw new Error("Training fehlt");
    expect(rising.benchOf(held).targetVolumeKg).toBe(2025);
    const plan = await rising.repos.plans.get(rising.planId);
    if (!plan?.revisions[0]) throw new Error("Plan fehlt");
    const { input } = plan.revisions[0];
    const steps = explain(rising.benchOf(held), held, input, BASE_PARAMS.defaults);
    expect(steps.targetVolume.steps.join()).toContain("Trainings ausgefallen");
    expect(JSON.stringify(steps)).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("Zieldatum", () => {
  const target = addDays(today(), WEEKS * 7 - 1);

  it("ändert nichts, solange genug Zeit ist", async () => {
    const plain = await setup("opposing");
    const aimed = await setup("opposing", { block: { targetDate: target } });
    const values = async ({ openBench, benchOf }: typeof plain) =>
      (await openBench()).map((session) => benchOf(session).drawnIntensity);
    expect(await values(aimed)).toEqual(await values(plain));
  });

  it("verteilt den Restweg und erreicht 85 % trotz ausgefallener Trainings", async () => {
    const { repos, planId, openBench, benchOf, train } = await setup("opposing", {
      block: { targetDate: target },
    });
    for (let index = 0; index < 8; index += 1) await train(addDays(today(), Math.floor(index * 3.5)));
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    // Nur noch fünf Trainings möglich: 14 Tage vor dem Ziel bei zwei pro Woche.
    const history = { trainings: await repos.trainings.list(), sets: await repos.trainings.allSets() };
    const sessions = await repos.plans.sessions(planId);
    const openIds = new Set((await openBench()).map(({ id }) => id));
    const left = currentSessions(plan, sessions, history, addDays(target, -14))
      .filter(({ id }) => openIds.has(id))
      .map(benchOf);
    const intensities = left.map(({ drawnIntensity }) => drawnIntensity);
    const before = 0.65 + (0.2 * 7) / 15;
    expect(intensities[0]).toBeCloseTo(before + (0.85 - before) / 5, 6);
    expect(intensities[4]).toBeCloseTo(0.85, 9);
    expect(intensities.slice(4).every((value) => Math.abs(value - 0.85) < 1e-9)).toBe(true);
    // Das ORM rechnet weiter mit den acht absolvierten Trainings.
    expect(left[0]?.point?.progress).toBe(4);
    expect(left[0]?.hints).toEqual([]);

    // Ist nur noch ein Training möglich, wird der Sprung markiert, aber nicht verhindert.
    const lastChance = currentSessions(plan, sessions, history, target)
      .filter(({ id }) => openIds.has(id))
      .map(benchOf);
    expect(lastChance[0]?.drawnIntensity).toBeCloseTo(0.85, 9);
    expect(lastChance[0]?.hints.map(({ code }) => code)).toEqual(["targetDateJump"]);

    // Nach dem Zieldatum geht es in normalen Schritten weiter.
    const late = currentSessions(plan, sessions, history, addDays(target, 1))
      .filter(({ id }) => openIds.has(id))
      .map(benchOf);
    expect(late[0]?.drawnIntensity).toBeCloseTo(before + 0.2 / 15, 6);
  });

  it("gilt auch für eigene Modi und nur für den passenden Abschnitt", async () => {
    const weeks = [0.7, 0.75, 0.8, 0.9].map((intensity, index) => ({
      key: String(index),
      intensity,
      volumeShare: 1,
    }));
    const { openBench, benchOf } = await setup("opposing", {
      block: {
        modeId: "custom",
        weeks: null,
        params: {},
        custom: { name: "Meiner", sourceId: null, weeks },
        // Heute bis in 14 Tagen: Platz für fünf statt acht Trainings.
        targetDate: addDays(today(), 14),
      },
    });
    const intensities = (await openBench()).map((session) => benchOf(session).drawnIntensity);
    expect(intensities).toHaveLength(8);
    expect(intensities[0]).toBe(0.7);
    expect(intensities.slice(4)).toEqual([0.9, 0.9, 0.9, 0.9]);
  });

  it("meldet, wie viele Trainings noch passen", () => {
    const blocks = [{ modeId: "opposing", weeks: 2, params: {}, targetDate: "2027-01-10" }];
    const messages = (day: string) => targetMessages(blocks, [0, 0, 1, 1], 2, day);
    expect(messages("2026-12-28")).toEqual([]);
    expect(messages("2027-01-08")[0]).toContain("etwa 1 von 4");
    expect(messages("2027-01-11")[0]).toContain("vorbei");
    expect(messages("2026-12-01")[0]).toContain("früher fertig");
  });

  it("prüft das Datum und entfällt bei festen Wochentagen", async () => {
    const { draft, context } = await setup("opposing");
    const early = {
      ...draft,
      blocks: draft.blocks.map((block) => ({ ...block, targetDate: addDays(today(), -1) })),
    };
    expect(findProblems(early, context).course).toHaveLength(1);
    const fixed: PlanDraft = { ...early, schedule: "fixed" };
    expect(findProblems(fixed, context).course).toEqual([]);
    expect(buildPlan(fixed, context).revision.input.blocks[0]).not.toHaveProperty("targetDate");
  });
});

describe("Plan mit freien Tagen ändern", () => {
  it("behält Absolviertes und Übersprungenes und füllt nur die Lücken", async () => {
    const { repos, planId, context, train, openBench, benchOf, isOpen } = await setup("opposing", {
      block: { targetDate: addDays(today(), WEEKS * 7 - 1) },
    });
    await train();
    const skipped = (await openBench())[0];
    if (!skipped) throw new Error("Training fehlt");
    await repos.plans.skip(skipped.id);
    const before = (await openBench()).map(benchOf);
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    const { draft } = editWizardState(plan);
    expect(draft).toMatchObject({ schedule: "free", progression: "training" });
    const again = buildPlan(draft, context);
    await repos.plans.revise(planId, again.plan, again.revision, again.sessions);
    expect(await repos.plans.sessions(planId)).toHaveLength(24);
    expect(await isOpen()).toHaveLength(22);
    // Unveränderte Eingaben ergeben dieselben Werte.
    expect((await openBench()).map(benchOf)).toEqual(before);
    expect(readBackup(await repos.backup.exportJson("2027-01-01T00:00:00.000Z"))).toMatchObject({
      ok: true,
    });
  });

  it("ordnet ein neues ORM nach absolvierten Trainings ein, nicht nach dem Kalender", async () => {
    const { repos, planId, train, bench, exercises } = await setup("steady");
    for (const days of [-20, -10]) await repos.trainings.update(await train(), { date: addDays(today(), days) });
    await repos.orms.add({ exerciseId: bench.id, ormKg: 110, date: today(), origin: "tested", bodyLoadKg: 0 });
    const plan = await repos.plans.get(planId);
    if (!plan) throw new Error("Plan fehlt");
    const sessions = await repos.plans.sessions(planId);
    const history = { trainings: await repos.trainings.list(), sets: await repos.trainings.allSets() };
    const { updates } = ormsForEditing(
      plan,
      exercises,
      currentOrms(await repos.orms.list()),
      BASE_PARAMS.defaults,
      [],
      (exerciseId, date) => progressBefore(plan, sessions, history, exerciseId, date),
    );
    // Zwei Trainings bei zwei pro Woche sind eine Woche Fortschritt.
    expect(updates.get(bench.id)?.forecastKg).toBeCloseTo(100.65, 2);
  });
});
