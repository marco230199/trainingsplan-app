import type { NumericParams } from "../engine/types";
import { createBackupRepository } from "./backup";
import { today, type IsoDate } from "./dates";
import { AppDatabase } from "./db";
import { newId } from "./id";
import { mergeSessions } from "./mergeSessions";
import { currentSessions, isFreePlan } from "./progress";
import { sortOrms } from "./records";
import type {
  BaseRecord,
  BodyweightEntry,
  CustomModeRecord,
  DatedSession,
  Draft,
  ExerciseRecord,
  OrmEntryRecord,
  PlannedSessionRecord,
  PlanRecord,
  PlanRevision,
  SettingsRecord,
  UserRecord,
} from "./schema";
import { createTrainingRepository } from "./trainings";

/**
 * Einziger Zugang der Oberfläche zu den Daten.
 * Ein späterer Server ersetzt nur diese Datei, nicht die Oberfläche.
 */
export function createRepositories(db: AppDatabase) {
  async function currentUser(): Promise<UserRecord> {
    const user = await db.users.toCollection().first();
    if (!user) throw new Error("Kein lokaler Nutzer vorhanden");
    return user;
  }

  async function newBase(): Promise<BaseRecord> {
    const now = new Date().toISOString();
    return { id: newId(), userId: (await currentUser()).id, createdAt: now, updatedAt: now };
  }

  const updatedNow = () => ({ updatedAt: new Date().toISOString() });

  const users = {
    current: currentUser,

    /** Ein Eintrag pro Tag. Ein zweiter am selben Tag ersetzt den ersten. */
    async addBodyweight(entry: BodyweightEntry): Promise<void> {
      await db.transaction("rw", db.users, async () => {
        const user = await currentUser();
        const others = user.bodyweights.filter((existing) => existing.date !== entry.date);
        const bodyweights = [...others, entry].sort((a, b) => a.date.localeCompare(b.date));
        await db.users.update(user.id, { bodyweights, ...updatedNow() });
      });
    },
  };

  async function currentSettings(): Promise<SettingsRecord> {
    const settings = await db.settings.toCollection().first();
    if (!settings) throw new Error("Einstellungen fehlen");
    return settings;
  }

  const settings = {
    current: currentSettings,

    /** Speichert nur Abweichungen vom Standard. */
    async setParams(id: string, defaults: NumericParams, params: NumericParams): Promise<void> {
      const changed = Object.fromEntries(
        Object.entries(params).filter(([key, value]) => value !== defaults[key]),
      );
      await db.transaction("rw", db.settings, async () => {
        const current = await currentSettings();
        await db.settings.update(current.id, {
          paramOverrides: { ...current.paramOverrides, [id]: changed },
          ...updatedNow(),
        });
      });
    },

    async update(
      changes: Partial<
        Pick<
          SettingsRecord,
          | "estimateAccurateUpToReps"
          | "disclaimerSeen"
          | "lastBackupAt"
          | "backupReminderDays"
          | "preciseTracking"
        >
      >,
    ): Promise<void> {
      await db.settings.update((await currentSettings()).id, { ...changes, ...updatedNow() });
    },
  };

  const exercises = {
    /** Alle Übungen in fester Reihenfolge, auch ausgeblendete. */
    list: () => db.exercises.toCollection().sortBy("sortOrder"),

    async add(exercise: Omit<Draft<ExerciseRecord>, "sortOrder">): Promise<string> {
      const base = await newBase();
      const all = await exercises.list();
      const sortOrder = (all.at(-1)?.sortOrder ?? -1) + 1;
      await db.exercises.add({ ...exercise, ...base, sortOrder });
      return base.id;
    },

    async update(id: string, changes: Partial<Draft<ExerciseRecord>>): Promise<void> {
      await db.exercises.update(id, { ...changes, ...updatedNow() });
    },
  };

  const orms = {
    /** Neuester Eintrag zuerst. */
    list: async (): Promise<OrmEntryRecord[]> => sortOrms(await db.ormEntries.toArray()),

    /** Alte Werte bleiben erhalten, deshalb gibt es kein Überschreiben. */
    async add(entry: Draft<OrmEntryRecord>): Promise<void> {
      await db.ormEntries.add({ ...entry, ...(await newBase()) });
    },
  };

  const customModes = {
    list: () => db.customModes.toCollection().sortBy("name"),

    /** null, wenn es den Modus nicht (mehr) gibt. */
    async get(id: string): Promise<CustomModeRecord | null> {
      return (await db.customModes.get(id)) ?? null;
    },

    async add(mode: Draft<CustomModeRecord>): Promise<string> {
      const base = await newBase();
      await db.customModes.add({ ...mode, ...base });
      return base.id;
    },

    /** Bestehende Pläne enthalten eine Kopie und bleiben unverändert. */
    async update(id: string, mode: Draft<CustomModeRecord>): Promise<void> {
      await db.customModes.update(id, { ...mode, ...updatedNow() });
    },

    remove: (id: string): Promise<void> => db.customModes.delete(id),
  };

  const plans = {
    async list(): Promise<PlanRecord[]> {
      const all = await db.plans.toArray();
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    /** null, wenn es den Plan nicht (mehr) gibt. */
    async get(id: string): Promise<PlanRecord | null> {
      return (await db.plans.get(id)) ?? null;
    },

    /** Trainings eines Plans auf dem heutigen Stand, siehe currentSessions. */
    async sessions(planId: string): Promise<PlannedSessionRecord[]> {
      const plan = await db.plans.get(planId);
      if (!plan) return [];
      const stored = await db.plannedSessions.where("planId").equals(planId).toArray();
      return currentSessions(plan, stored, await history(), today());
    },

    /** Alle geplanten Trainings aller Pläne, nach Datum. Freie Tage ohne Datum stehen am Ende. */
    async allSessions(): Promise<PlannedSessionRecord[]> {
      const stored = await db.plannedSessions.toArray();
      const trainings = await history();
      const sessions = (await db.plans.toArray()).flatMap((plan) =>
        currentSessions(
          plan,
          stored.filter(({ planId }) => planId === plan.id),
          trainings,
          today(),
        ),
      );
      return sessions.sort((a, b) =>
        a.date === null || b.date === null
          ? Number(a.date === null) - Number(b.date === null)
          : a.date.localeCompare(b.date),
      );
    },

    /**
     * Freie Tage: Das Training wird ausgelassen. Der Plan geht weiter, der Fortschritt bleibt stehen.
     * Die Werte werden festgeschrieben, damit die Stelle im Plan erhalten bleibt.
     */
    skip: (sessionId: string, date: IsoDate = today()): Promise<void> =>
      db.transaction("rw", db.tables, async () => {
        const stored = await db.plannedSessions.get(sessionId);
        const plan = stored && (await db.plans.get(stored.planId));
        if (!stored || !plan || !isFreePlan(plan)) return;
        const all = await db.plannedSessions.where("planId").equals(plan.id).toArray();
        const session = currentSessions(
          plan,
          all,
          await history(),
          date,
          sessionId,
        ).find(({ id }) => id === sessionId);
        if (session?.date !== null) return;
        await db.plannedSessions.put({ ...session, skipped: true, ...updatedNow() });
      }),

    unskip: (sessionId: string): Promise<void> =>
      db.transaction("rw", db.plannedSessions, async () => {
        const stored = await db.plannedSessions.get(sessionId);
        if (!stored) return;
        delete stored.skipped;
        await db.plannedSessions.put({ ...stored, ...updatedNow() });
      }),

    /** Speichert Plan und Trainings gemeinsam oder gar nicht. */
    create: (plan: Draft<PlanRecord>, sessions: DatedSession[]): Promise<string> =>
      db.transaction("rw", db.users, db.plans, db.plannedSessions, async () => {
        const base = await newBase();
        await db.plans.add({ ...plan, ...base });
        await db.plannedSessions.bulkAdd(
          sessions.map((session) => ({
            ...session,
            ...base,
            id: newId(),
            planId: base.id,
            revision: 0,
          })),
        );
        return base.id;
      }),

    /** Planänderung. Begonnene, absolvierte und vergangene Trainings bleiben unverändert. */
    revise: (
      id: string,
      { name, weeks }: Pick<PlanRecord, "name" | "weeks">,
      revision: PlanRevision,
      generated: DatedSession[],
    ): Promise<void> =>
      db.transaction("rw", db.users, db.plans, db.plannedSessions, db.loggedSessions, async () => {
        const plan = await db.plans.get(id);
        if (!plan) throw new Error("Diesen Plan gibt es nicht mehr");
        const existing = await db.plannedSessions.where("planId").equals(id).toArray();
        const { kept, added } = mergeSessions(existing, await startedIds(), generated, today());
        const keptIds = new Set(kept.map((session) => session.id));

        await db.plans.update(id, {
          name,
          weeks,
          revisions: [...plan.revisions, revision],
          ...updatedNow(),
        });
        await db.plannedSessions.bulkDelete(
          existing.map((session) => session.id).filter((sessionId) => !keptIds.has(sessionId)),
        );
        const base = await newBase();
        await db.plannedSessions.bulkAdd(
          added.map((session) => ({
            ...session,
            ...base,
            id: newId(),
            planId: id,
            revision: plan.revisions.length,
          })),
        );
      }),

    /** Absolvierte Trainings bleiben erhalten und gelten danach als freie Trainings. */
    remove: (id: string): Promise<void> =>
      db.transaction("rw", db.plans, db.plannedSessions, db.loggedSessions, async () => {
        const sessionIds = await db.plannedSessions.where("planId").equals(id).primaryKeys();
        await db.loggedSessions
          .where("plannedSessionId")
          .anyOf(sessionIds)
          .modify({ plannedSessionId: null });
        await db.plannedSessions.bulkDelete(sessionIds);
        await db.plans.delete(id);
      }),
  };

  const history = async () => ({
    trainings: await db.loggedSessions.toArray(),
    sets: await db.loggedSets.toArray(),
  });

  /** Geplante Trainings, die begonnen oder absolviert wurden. */
  async function startedIds(): Promise<Set<string>> {
    const logged = await db.loggedSessions.toArray();
    return new Set(logged.flatMap((session) => session.plannedSessionId ?? []));
  }

  return {
    users,
    settings,
    exercises,
    orms,
    customModes,
    plans,
    trainings: createTrainingRepository(db, newBase),
    backup: createBackupRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;

export const repositories: Repositories = createRepositories(new AppDatabase());

export { currentOrms, latestBodyweight } from "./records";
export { isSetComplete, type SetChanges } from "./trainings";
