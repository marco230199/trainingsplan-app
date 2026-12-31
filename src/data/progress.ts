import {
  planOpenSessions,
  type ExerciseState,
  type OpenSession,
} from "../engine/plan/progression";
import { timesPerWeek } from "../engine/plan/course";
import { progressPerTraining } from "../engine/formulas/f12Progress";
import { createRng } from "../engine/rng";
import { daysBetween, type IsoDate } from "./dates";
import {
  latestRevision,
  type DatedSession,
  type LoggedSessionRecord,
  type LoggedSetRecord,
  type PlanRecord,
  type PlanRevision,
} from "./schema";

/** Geplantes Training, gespeichert oder noch in der Vorschau. */
export type PlanSession = DatedSession & { id?: string; revision: number; skipped?: true };

/** Alles, was über den Stand der Trainings bekannt sein muss. */
export interface TrainingHistory {
  trainings: readonly LoggedSessionRecord[];
  sets: readonly LoggedSetRecord[];
}

export const NO_TRAININGS: TrainingHistory = { trainings: [], sets: [] };

type PlanRevisions = Pick<PlanRecord, "revisions">;

export function isFreePlan(plan: PlanRevisions): boolean {
  return latestRevision(plan).schedule === "free";
}

/** Freie Tage stehen in der Reihenfolge des Plans, feste nach Datum. */
export function sortSessions<T extends PlanSession>(plan: PlanRevisions, sessions: T[]): T[] {
  const dayOrder = latestRevision(plan).input.days.map((day) => day.id);
  return [...sessions].sort(
    (a, b) =>
      a.week - b.week ||
      (a.date !== null && b.date !== null && !isFreePlan(plan)
        ? a.date.localeCompare(b.date)
        : dayOrder.indexOf(a.dayId) - dayOrder.indexOf(b.dayId)),
  );
}

/**
 * Trainings eines Plans auf dem heutigen Stand. Begonnene und übersprungene behalten ihre Werte.
 * Offene werden bei Steigerung von Training zu Training aus den absolvierten neu berechnet (F12).
 * Ältere Pläne rechnen wochenweise, dort bleibt alles, wie es gespeichert ist.
 */
export function currentSessions<T extends PlanSession>(
  plan: PlanRevisions,
  sessions: readonly T[],
  history: TrainingHistory,
  today: IsoDate,
  /** Dieses offene Training findet als Nächstes statt, auch wenn andere vor ihm stehen. */
  nextId?: string,
): T[] {
  const isFree = isFreePlan(plan);
  const trainingBySession = new Map(
    history.trainings.map((training) => [training.plannedSessionId, training]),
  );
  const trainingOf = ({ id }: T) => (id === undefined ? undefined : trainingBySession.get(id));
  // Freie Tage bekommen das Datum, an dem das Training stattfand.
  const sorted = sortSessions(plan, [...sessions]).map((session) =>
    isFree ? { ...session, date: trainingOf(session)?.date ?? null } : session,
  );
  if (latestRevision(plan).input.progression === undefined) return sorted;

  const isOpen = (session: T) => !trainingOf(session) && !session.skipped;
  const states = new Map<string, ExerciseState>();
  for (const session of sorted.filter((candidate) => !isOpen(candidate))) {
    addToHistory(states, session, plan, trainingOf(session), history.sets);
  }

  const isNext = ({ id }: T) => Number(id !== undefined && id === nextId);
  const open = sorted
    .filter(isOpen)
    .sort((a, b) => isNext(b) - isNext(a));
  const planned = planOpenSessions(
    open.map((session) => toOpenSession(session, revisionOf(plan, session), today)),
    states,
    { isFree, daysUntil: (date) => daysBetween(today, date) },
  );
  const updated = new Map(open.map((session, index) => [session, planned[index]]));
  return sorted.map((session) => ({ ...session, ...updated.get(session) }));
}

function addToHistory(
  states: Map<string, ExerciseState>,
  session: PlanSession,
  plan: PlanRevisions,
  training: LoggedSessionRecord | undefined,
  sets: readonly LoggedSetRecord[],
): void {
  const { input } = revisionOf(plan, session);
  const seen = new Set<string>();
  for (const { exerciseId, point } of session.exercises) {
    if (!point || seen.has(exerciseId)) continue;
    seen.add(exerciseId);
    const before = states.get(exerciseId) ?? { lastPosition: null, progress: 0 };
    states.set(exerciseId, {
      lastPosition: Math.max(before.lastPosition ?? 0, point.position),
      progress:
        before.progress +
        (training && wasPerformed(training, exerciseId, sets)
          ? progressPerTraining(timesPerWeek(input, exerciseId))
          : 0),
    });
  }
}

/** Ein laufendes Training gilt als absolviert, ein beendetes nur mit mindestens einem Arbeitssatz. */
export function wasPerformed(
  training: LoggedSessionRecord,
  exerciseId: string,
  sets: readonly LoggedSetRecord[],
): boolean {
  if (training.finishedAt === null) return true;
  return sets.some(
    (set) =>
      set.loggedSessionId === training.id &&
      set.exerciseId === exerciseId &&
      set.status === "done" &&
      !set.isWarmup,
  );
}

/** Fortschritt einer Übung vor einem Tag, z. B. um ein neues ORM einzuordnen. */
export function progressBefore(
  plan: PlanRevisions,
  sessions: readonly PlanSession[],
  { trainings, sets }: TrainingHistory,
  exerciseId: string,
  date: IsoDate,
): number {
  return trainings
    .filter((training) => training.date < date)
    .reduce((sum, training) => {
      const session = sessions.find(
        ({ id }) => id !== undefined && id === training.plannedSessionId,
      );
      const isPlanned = session?.exercises.some((planned) => planned.exerciseId === exerciseId);
      if (!session || !isPlanned || !wasPerformed(training, exerciseId, sets)) return sum;
      const { input } = revisionOf(plan, session);
      return sum + progressPerTraining(timesPerWeek(input, exerciseId));
    }, 0);
}

function revisionOf(plan: PlanRevisions, session: PlanSession): PlanRevision {
  const revision = plan.revisions[session.revision];
  if (!revision) throw new Error("Zu diesem Training fehlt die Fassung des Plans");
  return revision;
}

function toOpenSession(
  { week, dayId, date }: PlanSession,
  { input, params, seed }: PlanRevision,
  today: IsoDate,
): OpenSession {
  const isMissed = date !== null && date < today;
  return { week, dayId, input, params, rng: createRng(seed), isMissed };
}
