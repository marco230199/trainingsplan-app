import { z } from "zod";
import { BACKUP_APP_ID, backupSchema, type Backup } from "./backupSchema";
import { DB_VERSION, type AppDatabase } from "./db";
import type { Feeling, SetStatus } from "./schema";
import {
  upgradePlanToVersion3,
  upgradePlanToVersion4,
  upgradePlanToVersion5,
  upgradeSettingsToVersion4,
} from "./upgrades";

const STATUS_LABELS: Record<SetStatus, string> = {
  open: "offen",
  done: "erledigt",
  skipped: "ausgelassen",
};

const FEELING_LABELS: Record<Feeling, string> = {
  easy: "einfach",
  right: "genau richtig",
  hard: "zu schwer",
};

export type BackupCheck = { ok: true; backup: Backup } | { ok: false; message: string };

/** Prüft eine Sicherungsdatei, ohne etwas zu speichern. */
export function readBackup(text: string): BackupCheck {
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    return { ok: false, message: "Die Datei ist keine gültige JSON-Datei." };
  }
  const header = content as { app?: unknown; dataVersion?: unknown } | null;
  if (header?.app !== BACKUP_APP_ID) {
    return { ok: false, message: "Die Datei ist keine Sicherung dieser App." };
  }
  if (typeof header.dataVersion === "number" && header.dataVersion > DB_VERSION) {
    return { ok: false, message: "Die Sicherung stammt aus einer neueren Version der App." };
  }
  const result = backupSchema.safeParse(upgradeBackup(content));
  if (result.success) return { ok: true, backup: result.data };
  const issue = result.error.issues[0];
  const place = issue && issue.path.length > 0 ? ` (Stelle: ${issue.path.join(".")})` : "";
  return {
    ok: false,
    message: `Die Sicherung ist unvollständig oder beschädigt: ${issue?.message ?? "unbekannt"}${place}`,
  };
}

/** Hebt ältere Sicherungen auf den aktuellen Stand. Den Inhalt prüft danach das Schema. */
function upgradeBackup(content: unknown): unknown {
  const old = olderBackupSchema.safeParse(content);
  if (!old.success) return content;
  const { data } = old;
  if (data.dataVersion < 3) data.plans.forEach(upgradePlanToVersion3);
  if (data.dataVersion < 4) {
    data.plans.forEach(upgradePlanToVersion4);
    data.settings.forEach(upgradeSettingsToVersion4);
  }
  data.plans.forEach(upgradePlanToVersion5);
  return { ...data, customModes: [], dataVersion: DB_VERSION };
}

const storedParams = z.record(z.string(), z.number());

/** Nur die Teile, die beim Anheben gebraucht werden. */
const olderBackupSchema = z.looseObject({
  dataVersion: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  settings: z.array(z.looseObject({ paramOverrides: z.record(z.string(), storedParams) })),
  plans: z.array(
    z.looseObject({
      modeId: z.string().optional(),
      revisions: z.array(
        z.looseObject({
          params: storedParams,
          days: z.array(z.looseObject({ weekday: z.number().optional() })),
          input: z.looseObject({ weeks: z.number().optional() }),
        }),
      ),
    }),
  ),
});

export function createBackupRepository(db: AppDatabase) {
  return {
    /** Alle Daten als ein zusammengehöriger Stand. */
    exportJson: (exportedAt: string): Promise<string> =>
      db.transaction("r", db.tables, async () => {
        const settings = await db.settings.toArray();
        const backup: Backup = {
          app: BACKUP_APP_ID,
          dataVersion: DB_VERSION,
          exportedAt,
          users: await db.users.toArray(),
          settings: settings.map((entry) => ({ ...entry, lastBackupAt: exportedAt })),
          exercises: await db.exercises.toArray(),
          ormEntries: await db.ormEntries.toArray(),
          plans: await db.plans.toArray(),
          plannedSessions: await db.plannedSessions.toArray(),
          loggedSessions: await db.loggedSessions.toArray(),
          loggedSets: await db.loggedSets.toArray(),
          customModes: await db.customModes.toArray(),
        };
        return JSON.stringify(backup, null, 2);
      }),

    /** Ersetzt alle Daten. Schlägt ein Schritt fehl, bleibt der alte Stand erhalten. */
    restore: (backup: Backup): Promise<void> =>
      db.transaction("rw", db.tables, async () => {
        await Promise.all(db.tables.map((table) => table.clear()));
        await db.users.bulkAdd(backup.users);
        await db.settings.bulkAdd(backup.settings);
        await db.exercises.bulkAdd(backup.exercises);
        await db.ormEntries.bulkAdd(backup.ormEntries);
        await db.plans.bulkAdd(backup.plans);
        await db.plannedSessions.bulkAdd(backup.plannedSessions);
        await db.loggedSessions.bulkAdd(backup.loggedSessions);
        await db.loggedSets.bulkAdd(backup.loggedSets);
        await db.customModes.bulkAdd(backup.customModes);
      }),

    /** Alle Sätze für die Tabellenkalkulation: Semikolon und Dezimalkomma wie im deutschen Excel. */
    exportCsv: (): Promise<string> =>
      db.transaction("r", db.tables, async () => {
        const exercises = new Map(
          (await db.exercises.toArray()).map((entry) => [entry.id, entry.name]),
        );
        const sessions = await db.loggedSessions.toArray();
        sessions.sort(
          (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
        );
        const sets = await db.loggedSets.toArray();
        const rows: (string | number | null)[][] = [
          [
            "Datum",
            "Training",
            "Übung",
            "Satz",
            "Status",
            "Aufwärmsatz",
            "Gewicht in kg",
            "Systemlast in kg",
            "Wiederholungen",
            "RIR",
            "ORM am Tag in kg",
            "Gefühl (ganze Übung)",
          ],
        ];
        for (const session of sessions) {
          for (const exerciseId of session.exerciseIds) {
            const feeling = session.feedback?.find(
              (entry) => entry.exerciseId === exerciseId,
            )?.feeling;
            sets
              .filter((set) => set.loggedSessionId === session.id && set.exerciseId === exerciseId)
              .sort((a, b) => a.order - b.order)
              .forEach((set, index) =>
                rows.push([
                  session.date,
                  session.name,
                  exercises.get(exerciseId) ?? "",
                  index + 1,
                  STATUS_LABELS[set.status],
                  set.isWarmup ? "ja" : "nein",
                  set.externalLoadKg,
                  set.loadKg,
                  set.reps,
                  set.rir,
                  set.ormKg,
                  feeling ? FEELING_LABELS[feeling] : null,
                ]),
              );
          }
        }
        return CSV_BYTE_ORDER_MARK + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
      }),
  };
}

/** Ohne diese Kennung zeigt Excel Umlaute falsch an. */
const CSV_BYTE_ORDER_MARK = "\uFEFF";
const CSV_DECIMALS = 2;

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") {
    return value.toLocaleString("de-DE", {
      useGrouping: false,
      maximumFractionDigits: CSV_DECIMALS,
    });
  }
  return /[";\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}
