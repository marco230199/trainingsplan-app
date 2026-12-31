import type { IsoDate } from "./dates";
import type { AppDatabase } from "./db";
import { findDay } from "./planDays";
import { currentSessions } from "./progress";
import { bodyweightOn, currentOrms, sortOrms } from "./records";
import {
  latestRevision,
  type BaseRecord,
  type Feeling,
  type LoggedSessionRecord,
  type LoggedSetRecord,
  type PlannedSessionRecord,
  type PlanRecord,
} from "./schema";

/** Diese Felder eines Satzes ändert der Nutzer beim Training. */
export type SetChanges = Partial<
  Pick<LoggedSetRecord, "externalLoadKg" | "reps" | "rir" | "isWarmup" | "status">
>;

type NewSet = Pick<LoggedSetRecord, "order" | "externalLoadKg" | "reps" | "isWarmup" | "isPlanned">;
type DayValues = Pick<LoggedSetRecord, "bodyLoadKg" | "ormKg">;

const updatedNow = () => ({ updatedAt: new Date().toISOString() });

export function createTrainingRepository(db: AppDatabase, newBase: () => Promise<BaseRecord>) {
  const setsOf = async (sessionId: string): Promise<LoggedSetRecord[]> => {
    const sets = await db.loggedSets.where("loggedSessionId").equals(sessionId).toArray();
    return sets.sort((a, b) => a.order - b.order);
  };

  async function requireSession(id: string): Promise<LoggedSessionRecord> {
    const session = await db.loggedSessions.get(id);
    if (!session) throw new Error("Dieses Training gibt es nicht mehr");
    return session;
  }

  /** Körpergewicht und ORM, die an diesem Tag gelten. Sie werden im Satz gespeichert. */
  async function dayValues(exerciseId: string, date: IsoDate): Promise<DayValues> {
    const exercise = await db.exercises.get(exerciseId);
    const user = await db.users.toCollection().first();
    if (!exercise || !user) throw new Error("Übung oder Nutzer fehlt");
    const orms = currentOrms(sortOrms(await db.ormEntries.toArray()), date);
    return {
      bodyLoadKg: exercise.bodyweightFactor * (bodyweightOn(user, date) ?? 0),
      ormKg: orms.get(exerciseId)?.ormKg ?? null,
    };
  }

  async function insertSet(
    sessionId: string,
    exerciseId: string,
    set: NewSet,
    day: DayValues,
  ): Promise<string> {
    const base = await newBase();
    await db.loggedSets.add({
      ...base,
      ...set,
      ...day,
      loggedSessionId: sessionId,
      exerciseId,
      status: "open",
      rir: null,
      loadKg: set.externalLoadKg === null ? null : set.externalLoadKg + day.bodyLoadKg,
    });
    return base.id;
  }

  /** Wird bei jeder Eingabe aufgerufen und hält die Systemlast passend zum Gewicht. */
  const updateSets = (ids: string[], changes: SetChanges): Promise<void> =>
    db.transaction("rw", db.loggedSets, async () => {
      for (const id of ids) {
        const set = await db.loggedSets.get(id);
        if (!set) continue;
        const external =
          changes.externalLoadKg === undefined ? set.externalLoadKg : changes.externalLoadKg;
        await db.loggedSets.update(id, {
          ...changes,
          loadKg: external === null ? null : external + set.bodyLoadKg,
          ...updatedNow(),
        });
      }
    });

  /**
   * Ab dem Start steht fest, was geplant war. Bis dahin hängen die Werte von den Trainings davor ab.
   * Spätere Änderungen an anderen Trainings wirken deshalb nicht zurück.
   */
  async function fixValues(
    stored: PlannedSessionRecord,
    plan: PlanRecord,
    date: IsoDate,
  ): Promise<PlannedSessionRecord> {
    // Ältere Pläne hängen nur von der Woche ab, dort steht von Anfang an alles fest.
    if (latestRevision(plan).input.progression === undefined) return stored;
    const sessions = await db.plannedSessions.where("planId").equals(plan.id).toArray();
    const history = {
      trainings: await db.loggedSessions.toArray(),
      sets: await db.loggedSets.toArray(),
    };
    // Ein übersprungenes Training wird wieder zu einem offenen, wenn man es doch beginnt.
    const reopened = { ...stored };
    delete reopened.skipped;
    const current = currentSessions(
      plan,
      sessions.map((session) => (session.id === stored.id ? reopened : session)),
      history,
      date,
      stored.id,
    ).find(({ id }) => id === stored.id);
    if (!current) return stored;
    await db.plannedSessions.put({ ...current, ...updatedNow() });
    return current;
  }

  const allTables = [
    db.users,
    db.exercises,
    db.ormEntries,
    db.plans,
    db.plannedSessions,
    db.loggedSessions,
    db.loggedSets,
  ];

  return {
    /** Neueste zuerst. */
    async list(): Promise<LoggedSessionRecord[]> {
      const sessions = await db.loggedSessions.toArray();
      return sessions.sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
      );
    },

    /** null, wenn es das Training nicht (mehr) gibt. */
    async get(id: string): Promise<LoggedSessionRecord | null> {
      return (await db.loggedSessions.get(id)) ?? null;
    },

    sets: setsOf,

    /** Alle Sätze aller Trainings, für die Auswertung. */
    allSets: (): Promise<LoggedSetRecord[]> => db.loggedSets.toArray(),

    /** Legt alle Sätze mit den Sollwerten an. Ein schon begonnenes Training wird fortgesetzt. */
    startPlanned: (plannedSessionId: string, date: IsoDate): Promise<string> =>
      db.transaction("rw", allTables, async () => {
        const running = await db.loggedSessions.where({ plannedSessionId }).first();
        if (running) return running.id;

        const stored = await db.plannedSessions.get(plannedSessionId);
        const plan = stored && (await db.plans.get(stored.planId));
        if (!stored || !plan) throw new Error("Dieses geplante Training gibt es nicht mehr");
        const planned = await fixValues(stored, plan, date);
        const revision = plan.revisions[planned.revision] ?? latestRevision(plan);
        const user = await db.users.toCollection().first();
        const bodyweightKg = (user && bodyweightOn(user, date)) ?? revision.input.bodyweightKg;

        const base = await newBase();
        await db.loggedSessions.add({
          ...base,
          name: findDay(revision.days, planned.dayId)?.name ?? plan.name,
          date,
          plannedSessionId,
          exerciseIds: planned.exercises.map((exercise) => exercise.exerciseId),
          finishedAt: null,
        });
        for (const exercise of planned.exercises) {
          const factor =
            revision.input.exercises.find(({ exercise: { id } }) => id === exercise.exerciseId)
              ?.exercise.bodyweightFactor ?? 0;
          for (const [order, reps] of exercise.repsPerSet.entries()) {
            await insertSet(
              base.id,
              exercise.exerciseId,
              {
                order,
                reps,
                externalLoadKg: exercise.externalLoadKg,
                isWarmup: false,
                isPlanned: true,
              },
              { bodyLoadKg: factor * bodyweightKg, ormKg: exercise.ormKg },
            );
          }
        }
        return base.id;
      }),

    async startFree(date: IsoDate): Promise<string> {
      const base = await newBase();
      await db.loggedSessions.add({
        ...base,
        name: "Freies Training",
        date,
        plannedSessionId: null,
        exerciseIds: [],
        finishedAt: null,
      });
      return base.id;
    },

    async update(
      id: string,
      changes: Partial<Pick<LoggedSessionRecord, "name" | "date">>,
    ): Promise<void> {
      await db.loggedSessions.update(id, { ...changes, ...updatedNow() });
    },

    /** Fügt die Übung mit einem leeren Satz hinzu. */
    addExercise: (sessionId: string, exerciseId: string): Promise<void> =>
      db.transaction("rw", allTables, async () => {
        const session = await requireSession(sessionId);
        if (session.exerciseIds.includes(exerciseId)) return;
        await db.loggedSessions.update(sessionId, {
          exerciseIds: [...session.exerciseIds, exerciseId],
          ...updatedNow(),
        });
        await insertSet(
          sessionId,
          exerciseId,
          { order: 0, externalLoadKg: null, reps: null, isWarmup: false, isPlanned: false },
          await dayValues(exerciseId, session.date),
        );
      }),

    removeExercise: (sessionId: string, exerciseId: string): Promise<void> =>
      db.transaction("rw", allTables, async () => {
        const session = await requireSession(sessionId);
        await db.loggedSessions.update(sessionId, {
          exerciseIds: session.exerciseIds.filter((id) => id !== exerciseId),
          ...(session.feedback && {
            feedback: session.feedback.filter((entry) => entry.exerciseId !== exerciseId),
          }),
          ...updatedNow(),
        });
        await db.loggedSets
          .where("loggedSessionId")
          .equals(sessionId)
          .filter((set) => set.exerciseId === exerciseId)
          .delete();
      }),

    /** Übernimmt Gewicht und Wiederholungen vom letzten Satz. Aufwärmsätze kommen leer an den Anfang. */
    addSet: (sessionId: string, exerciseId: string, isWarmup: boolean): Promise<string> =>
      db.transaction("rw", allTables, async () => {
        const session = await requireSession(sessionId);
        const sets = (await setsOf(sessionId)).filter((set) => set.exerciseId === exerciseId);
        const last = sets.at(-1);
        const day = last ?? (await dayValues(exerciseId, session.date));
        // Aufwärmsätze stehen vor den Arbeitssätzen, untereinander in der Reihenfolge des Anlegens.
        const lastWarmup = sets.findLast((set) => set.isWarmup);
        const firstWork = sets.find((set) => !set.isWarmup);
        const warmupOrder = lastWarmup
          ? lastWarmup.order + ((firstWork?.order ?? lastWarmup.order + 2) - lastWarmup.order) / 2
          : (firstWork?.order ?? 0) - 1;
        return insertSet(
          sessionId,
          exerciseId,
          {
            order: isWarmup ? warmupOrder : (last?.order ?? -1) + 1,
            externalLoadKg: isWarmup ? null : (last?.externalLoadKg ?? null),
            reps: isWarmup ? null : (last?.reps ?? null),
            isWarmup,
            isPlanned: false,
          },
          { bodyLoadKg: day.bodyLoadKg, ormKg: day.ormKg },
        );
      }),

    updateSet: (id: string, changes: SetChanges): Promise<void> => updateSets([id], changes),
    updateSets,

    /**
     * Einfaches Tracking: Die Bewertung erledigt alle offenen Arbeitssätze mit ihren eingetragenen
     * Werten. null nimmt sie zurück und öffnet nur die so erledigten Sätze wieder.
     */
    rateExercise: (
      sessionId: string,
      exerciseId: string,
      feeling: Feeling | null,
    ): Promise<void> =>
      db.transaction("rw", db.loggedSessions, db.loggedSets, async () => {
        const session = await requireSession(sessionId);
        const sets = (await setsOf(sessionId)).filter(
          (set) => set.exerciseId === exerciseId && !set.isWarmup,
        );
        const feedback = session.feedback ?? [];
        const others = feedback.filter((entry) => entry.exerciseId !== exerciseId);
        const completedBefore =
          feedback.find((entry) => entry.exerciseId === exerciseId)?.completedSetIds ?? [];
        const setStatus = (ids: string[], status: LoggedSetRecord["status"]) =>
          db.loggedSets
            .where("id")
            .anyOf(ids)
            .modify({ status, ...updatedNow() });

        if (feeling === null) {
          const stillDone = sets.filter(
            (set) => completedBefore.includes(set.id) && set.status === "done",
          );
          await setStatus(
            stillDone.map((set) => set.id),
            session.finishedAt === null ? "open" : "skipped",
          );
          await db.loggedSessions.update(sessionId, { feedback: others, ...updatedNow() });
          return;
        }
        // Nachträglich bewertet: Wurde die Übung ganz ausgelassen, gilt sie jetzt als gemacht.
        const wasSkipped = sets.every((set) => set.status === "skipped");
        const completed = sets
          .filter((set) => (set.status === "open" || wasSkipped) && isSetComplete(set))
          .map((set) => set.id);
        await setStatus(completed, "done");
        const completedSetIds = [...new Set([...completedBefore, ...completed])];
        await db.loggedSessions.update(sessionId, {
          feedback: [...others, { exerciseId, feeling, completedSetIds }],
          ...updatedNow(),
        });
      }),

    async removeSet(id: string): Promise<void> {
      await db.loggedSets.delete(id);
    },

    /** Offene Sätze gelten als ausgelassen. Ein inzwischen eingetragenes ORM wird ergänzt. */
    finish: (id: string): Promise<void> =>
      db.transaction("rw", allTables, async () => {
        const session = await requireSession(id);
        for (const set of await setsOf(id)) {
          await db.loggedSets.update(set.id, {
            status: set.status === "open" ? "skipped" : set.status,
            ormKg: set.ormKg ?? (await dayValues(set.exerciseId, session.date)).ormKg,
            ...updatedNow(),
          });
        }
        await db.loggedSessions.update(id, {
          finishedAt: new Date().toISOString(),
          ...updatedNow(),
        });
      }),

    remove: (id: string): Promise<void> =>
      db.transaction("rw", db.loggedSessions, db.loggedSets, async () => {
        await db.loggedSets.where("loggedSessionId").equals(id).delete();
        await db.loggedSessions.delete(id);
      }),
  };
}

/** Ein Satz ist vollständig, wenn Gewicht und ganze Wiederholungen eingetragen sind. */
export function isSetComplete(
  set: Pick<LoggedSetRecord, "externalLoadKg" | "bodyLoadKg" | "reps">,
): boolean {
  return (
    set.externalLoadKg !== null &&
    set.externalLoadKg >= 0 &&
    set.externalLoadKg + set.bodyLoadKg > 0 &&
    set.reps !== null &&
    Number.isInteger(set.reps) &&
    set.reps >= 0
  );
}
