import { z } from "zod";
import { PLAN_MODES } from "../engine/modes";
import { CUSTOM_MODE_ID } from "../engine/modes/blockMode";
import { totalWeeks } from "../engine/plan/course";
import type { PlanBlock } from "../engine/types";
import { isIsoDate } from "./dates";
import { DB_VERSION } from "./db";
import type {
  CustomModeRecord,
  ExerciseRecord,
  LoggedSessionRecord,
  LoggedSetRecord,
  OrmEntryRecord,
  PlannedSessionRecord,
  PlanRecord,
  SettingsRecord,
  UserRecord,
} from "./schema";

/** Genaue Beschreibung der Sicherungsdatei. Unbekannte Felder fallen auf, statt still zu verschwinden. */
const base = {
  id: z.string().min(1),
  userId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
};
const isoDate = z.string().refine(isIsoDate, "Ungültiges Datum");
const numericParams = z.record(z.string(), z.number());
const nullableNumber = z.number().nullable();

const engineExercise = {
  id: z.string(),
  curveId: z.enum(["bench", "general"]),
  weightStepKg: z.number().positive(),
  bodyweightFactor: z.number().min(0),
  muscleShares: z.record(z.string(), z.number()),
};

const user = z.strictObject({
  ...base,
  name: z.string(),
  bodyweights: z.array(z.strictObject({ date: isoDate, kg: z.number().positive() })),
}) satisfies z.ZodType<UserRecord>;

const settings = z.strictObject({
  ...base,
  paramOverrides: z.record(z.string(), numericParams),
  estimateAccurateUpToReps: z.number(),
  disclaimerSeen: z.boolean(),
  lastBackupAt: z.string().nullable(),
  backupReminderDays: z.number(),
  preciseTracking: z.boolean().optional(),
}) satisfies z.ZodType<SettingsRecord>;

const exercise = z.strictObject({
  ...base,
  ...engineExercise,
  name: z.string(),
  unilateral: z.boolean(),
  yearlyOrmGain: nullableNumber,
  archived: z.boolean(),
  sortOrder: z.number(),
}) satisfies z.ZodType<ExerciseRecord>;

const ormEntry = z.strictObject({
  ...base,
  exerciseId: z.string(),
  ormKg: z.number().positive(),
  date: isoDate,
  origin: z.enum(["tested", "estimated"]),
  bodyLoadKg: z.number(),
}) satisfies z.ZodType<OrmEntryRecord>;

const weekValues = z.array(
  z.strictObject({ intensity: z.number().positive(), volumeShare: z.number().positive() }),
);

const customMode = z.strictObject({
  ...base,
  name: z.string(),
  weeks: weekValues.min(1),
}) satisfies z.ZodType<CustomModeRecord>;

const blocks = z
  .array(
    z.strictObject({
      modeId: z.string(),
      weeks: z.number().int().min(1),
      params: numericParams,
      custom: z.strictObject({ name: z.string(), weeks: weekValues }).optional(),
      targetDate: isoDate.optional(),
    }),
  )
  .min(1);

const dayShift = { intensity: z.number(), volume: z.number().gt(-1) };

const plan = z.strictObject({
  ...base,
  name: z.string(),
  startDate: isoDate,
  weeks: z.number().int().min(1),
  revisions: z
    .array(
      z.strictObject({
        createdAt: z.string(),
        params: numericParams,
        seed: z.string(),
        engineVersion: z.string(),
        schedule: z.literal("free").optional(),
        days: z.array(
          z.strictObject({
            id: z.string(),
            name: z.string(),
            weekdays: z.array(z.number().int().min(0).max(6)).min(1),
            exerciseIds: z.array(z.string()),
            shifts: z.array(z.strictObject({ ...dayShift, weekday: z.number().int() })).optional(),
          }),
        ),
        input: z.strictObject({
          blocks,
          bodyweightKg: z.number(),
          progression: z.literal("training").optional(),
          days: z.array(
            z.strictObject({
              id: z.string(),
              exerciseIds: z.array(z.string()),
              shift: z.strictObject(dayShift).optional(),
            }),
          ),
          exercises: z.array(
            z.strictObject({
              exercise: z.strictObject(engineExercise),
              startOrmKg: z.number(),
              startVolume: z.discriminatedUnion("kind", [
                z.strictObject({ kind: z.literal("calculated") }),
                z.strictObject({ kind: z.literal("manual"), volumeKg: z.number() }),
              ]),
              yearlyOrmGain: z.number().optional(),
              blocks: blocks.optional(),
            }),
          ),
        }),
      }),
    )
    .min(1),
}) satisfies z.ZodType<PlanRecord>;

const hint = z.discriminatedUnion("code", [
  z.strictObject({
    code: z.literal("belowBodyweight"),
    targetLoadKg: z.number(),
    bodyLoadKg: z.number(),
  }),
  z.strictObject({
    code: z.literal("raisedToSmallestStep"),
    targetLoadKg: z.number(),
    loadKg: z.number(),
  }),
  z.strictObject({ code: z.literal("aboveOrm"), intensity: z.number() }),
  z.strictObject({ code: z.literal("targetDateJump"), from: z.number(), to: z.number() }),
  z.strictObject({
    code: z.literal("manySetsPerExercise"),
    exerciseId: z.string(),
    sets: z.number(),
    threshold: z.number(),
  }),
  z.strictObject({
    code: z.literal("manySetsPerMuscle"),
    muscle: z.string(),
    sets: z.number(),
    threshold: z.number(),
  }),
]);

const plannedSession = z.strictObject({
  ...base,
  planId: z.string(),
  revision: z.number().int().min(0),
  week: z.number().int().min(0),
  dayId: z.string(),
  date: isoDate.nullable(),
  skipped: z.literal(true).optional(),
  hints: z.array(hint),
  exercises: z.array(
    z.strictObject({
      exerciseId: z.string(),
      ormKg: z.number(),
      startOrmKg: z.number(),
      startVolumeKg: z.number(),
      point: z.strictObject({ position: z.number(), progress: z.number() }).optional(),
      targetVolumeKg: z.number(),
      drawnIntensity: z.number(),
      actualIntensity: z.number(),
      loadKg: z.number(),
      externalLoadKg: z.number(),
      possibleReps: z.number(),
      workReps: z.number(),
      repsPerSet: z.array(z.number()),
      plannedVolumeKg: z.number(),
      hints: z.array(hint),
    }),
  ),
}) satisfies z.ZodType<PlannedSessionRecord>;

const loggedSession = z.strictObject({
  ...base,
  name: z.string(),
  date: isoDate,
  plannedSessionId: z.string().nullable(),
  exerciseIds: z.array(z.string()),
  finishedAt: z.string().nullable(),
  feedback: z
    .array(
      z.strictObject({
        exerciseId: z.string(),
        feeling: z.enum(["easy", "right", "hard"]),
        completedSetIds: z.array(z.string()),
      }),
    )
    .optional(),
}) satisfies z.ZodType<LoggedSessionRecord>;

const loggedSet = z.strictObject({
  ...base,
  loggedSessionId: z.string(),
  exerciseId: z.string(),
  order: z.number(),
  status: z.enum(["open", "done", "skipped"]),
  isWarmup: z.boolean(),
  isPlanned: z.boolean(),
  externalLoadKg: nullableNumber,
  bodyLoadKg: z.number(),
  loadKg: nullableNumber,
  reps: nullableNumber,
  rir: nullableNumber,
  ormKg: nullableNumber,
}) satisfies z.ZodType<LoggedSetRecord>;

export const BACKUP_APP_ID = "trainingsplan";

export const backupSchema = z
  .strictObject({
    app: z.literal(BACKUP_APP_ID),
    dataVersion: z.literal(DB_VERSION),
    exportedAt: z.string(),
    users: z.array(user).length(1),
    settings: z.array(settings).length(1),
    exercises: z.array(exercise),
    ormEntries: z.array(ormEntry),
    plans: z.array(plan),
    plannedSessions: z.array(plannedSession),
    loggedSessions: z.array(loggedSession),
    loggedSets: z.array(loggedSet),
    customModes: z.array(customMode),
  })
  .superRefine((backup, context) => {
    const problem = findBrokenReference(backup);
    if (problem) context.addIssue({ code: "custom", message: problem });
  });

export type Backup = z.infer<typeof backupSchema>;

/** Prüft, ob alle Verweise zwischen den Datensätzen aufgehen. */
function findBrokenReference(backup: {
  exercises: ExerciseRecord[];
  ormEntries: OrmEntryRecord[];
  plans: PlanRecord[];
  plannedSessions: PlannedSessionRecord[];
  loggedSessions: LoggedSessionRecord[];
  loggedSets: LoggedSetRecord[];
}): string | null {
  const idsOf = (records: { id: string }[]) => new Set(records.map((record) => record.id));
  const exerciseIds = idsOf(backup.exercises);
  const plannedIds = idsOf(backup.plannedSessions);
  const loggedIds = idsOf(backup.loggedSessions);
  const plans = new Map(backup.plans.map((entry) => [entry.id, entry]));
  const allExist = (ids: string[]) => ids.every((id) => exerciseIds.has(id));

  for (const { input } of backup.plans.flatMap(({ revisions }) => revisions)) {
    const ownCourses = input.exercises.flatMap((entry) => (entry.blocks ? [entry.blocks] : []));
    for (const block of [input.blocks, ...ownCourses].flat()) {
      const problem = findBrokenBlock(block);
      if (problem) return problem;
    }
    if (ownCourses.some((course) => totalWeeks(course) !== totalWeeks(input.blocks))) {
      return "Der eigene Verlauf einer Übung ist nicht so lang wie der Plan.";
    }
  }
  const exercisesExist =
    allExist(backup.ormEntries.map((entry) => entry.exerciseId)) &&
    allExist(backup.loggedSets.map((entry) => entry.exerciseId)) &&
    allExist(backup.loggedSessions.flatMap((entry) => entry.exerciseIds)) &&
    allExist(backup.plannedSessions.flatMap((s) => s.exercises.map((entry) => entry.exerciseId)));
  if (!exercisesExist) return "Ein Eintrag verweist auf eine fehlende Übung.";

  for (const session of backup.plannedSessions) {
    const revision = plans.get(session.planId)?.revisions[session.revision];
    const inputIds = revision?.input.exercises.map((entry) => entry.exercise.id) ?? [];
    if (!revision || session.exercises.some((entry) => !inputIds.includes(entry.exerciseId))) {
      return "Ein geplantes Training passt zu keinem Plan.";
    }
  }
  if (backup.loggedSets.some((set) => !loggedIds.has(set.loggedSessionId))) {
    return "Ein Satz gehört zu keinem Training.";
  }
  const brokenLink = backup.loggedSessions.some(
    (session) => session.plannedSessionId !== null && !plannedIds.has(session.plannedSessionId),
  );
  return brokenLink ? "Ein Training verweist auf ein fehlendes geplantes Training." : null;
}

function findBrokenBlock(block: PlanBlock): string | null {
  if (block.modeId === CUSTOM_MODE_ID) {
    return block.custom?.weeks.length === block.weeks
      ? null
      : "Ein eigener Modus passt nicht zur Dauer seines Abschnitts.";
  }
  const mode = PLAN_MODES.find(({ id }) => id === block.modeId);
  if (!mode) return "Ein Plan nutzt einen unbekannten Planmodus.";
  return mode.paramsSchema.safeParse(block.params).success
    ? null
    : "Ein Planabschnitt hat ungültige Werte.";
}
