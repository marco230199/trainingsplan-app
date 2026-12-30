import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_EXERCISES } from "./defaultExercises";
import { newId } from "./id";
import {
  DEFAULT_BACKUP_REMINDER_DAYS,
  DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS,
  type BaseRecord,
  type CustomModeRecord,
  type ExerciseRecord,
  type LoggedSessionRecord,
  type LoggedSetRecord,
  type OrmEntryRecord,
  type PlannedSessionRecord,
  type PlanRecord,
  type SettingsRecord,
  type UserRecord,
} from "./schema";
import {
  upgradePlanToVersion3,
  upgradePlanToVersion4,
  upgradePlanToVersion5,
  upgradeSettingsToVersion4,
} from "./upgrades";

const DB_NAME = "trainingsplan";
export const DB_VERSION = 5;

export class AppDatabase extends Dexie {
  users!: EntityTable<UserRecord, "id">;
  settings!: EntityTable<SettingsRecord, "id">;
  exercises!: EntityTable<ExerciseRecord, "id">;
  ormEntries!: EntityTable<OrmEntryRecord, "id">;
  plans!: EntityTable<PlanRecord, "id">;
  plannedSessions!: EntityTable<PlannedSessionRecord, "id">;

  loggedSessions!: EntityTable<LoggedSessionRecord, "id">;
  loggedSets!: EntityTable<LoggedSetRecord, "id">;
  customModes!: EntityTable<CustomModeRecord, "id">;

  constructor(name = DB_NAME) {
    super(name);
    // Eine veröffentlichte Version nie ändern. Neue Felder oder Tabellen kommen als
    // weitere Version mit upgrade(...) darunter.
    this.version(1).stores({
      users: "id",
      settings: "id, userId",
      exercises: "id, userId",
      ormEntries: "id, userId, exerciseId",
      plans: "id, userId",
      plannedSessions: "id, userId, planId",
    });
    // Phase 3: Tracking, Backup-Erinnerung und Fassungen von Plänen.
    this.version(2)
      .stores({
        loggedSessions: "id, userId, plannedSessionId",
        loggedSets: "id, userId, loggedSessionId, exerciseId",
      })
      .upgrade(async (transaction) => {
        await transaction
          .table("settings")
          .toCollection()
          .modify((settings) => {
            settings.lastBackupAt = null;
            settings.backupReminderDays = DEFAULT_BACKUP_REMINDER_DAYS;
          });
        await transaction
          .table("plans")
          .toCollection()
          .modify((plan) => {
            const { params, seed, engineVersion, days, input, createdAt } = plan;
            plan.revisions = [{ createdAt, params, seed, engineVersion, days, input }];
            delete plan.params;
            delete plan.seed;
            delete plan.engineVersion;
            delete plan.days;
            delete plan.input;
          });
        await transaction.table("plannedSessions").toCollection().modify({ revision: 0 });
      });
    // Trainingstage können mehrmals pro Woche stattfinden.
    this.version(3)
      .stores({})
      .upgrade((transaction) =>
        transaction.table("plans").toCollection().modify(upgradePlanToVersion3),
      );
    // Phase 5: Pläne aus mehreren Abschnitten mit eigenem Modus.
    this.version(4)
      .stores({})
      .upgrade(async (transaction) => {
        await transaction.table("plans").toCollection().modify(upgradePlanToVersion4);
        await transaction.table("settings").toCollection().modify(upgradeSettingsToVersion4);
      });
    // Phase 6: eigene Modi.
    this.version(DB_VERSION)
      .stores({ customModes: "id, userId" })
      .upgrade((transaction) =>
        transaction.table("plans").toCollection().modify(upgradePlanToVersion5),
      );
    // Läuft genau einmal, wenn die Datenbank angelegt wird.
    this.on("populate", () => this.fillWithDefaults());
  }

  private fillWithDefaults(): void {
    const userId = newId();
    const base = (): BaseRecord => {
      const now = new Date().toISOString();
      return { id: newId(), userId, createdAt: now, updatedAt: now };
    };
    this.users.add({ ...base(), id: userId, name: "", bodyweights: [] });
    this.settings.add({
      ...base(),
      paramOverrides: {},
      estimateAccurateUpToReps: DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS,
      disclaimerSeen: false,
      lastBackupAt: null,
      backupReminderDays: DEFAULT_BACKUP_REMINDER_DAYS,
    });
    this.exercises.bulkAdd(
      DEFAULT_EXERCISES.map((template, index) => ({
        ...template,
        ...base(),
        yearlyOrmGain: null,
        archived: false,
        sortOrder: index,
      })),
    );
  }
}
