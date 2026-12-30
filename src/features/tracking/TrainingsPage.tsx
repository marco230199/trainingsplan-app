import { formatDate, today, WEEKDAYS, weekdayOf } from "../../data/dates";
import { findDay } from "../../data/planDays";
import { repositories } from "../../data/repositories";
import type { ExerciseRecord, PlannedSessionRecord, PlanRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { Button } from "../../ui/Button";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { BackupReminder } from "./BackupReminder";
import { openTraining, TrainingLink } from "./TrainingLink";

const UPCOMING_COUNT = 3;

export function TrainingsPage() {
  const trainings = useLive(repositories.trainings.list);
  const planned = useLive(repositories.plans.allSessions);
  const plans = useLive(repositories.plans.list);
  const exercises = useLive(repositories.exercises.list);
  const settings = useLive(repositories.settings.current);
  if (!trainings || !planned || !plans || !exercises || !settings) return <Loading />;

  const startedIds = new Set(trainings.map((training) => training.plannedSessionId));
  const notStarted = planned.filter((session) => !startedIds.has(session.id));
  const upcoming = notStarted.filter((session) => session.date >= today()).slice(0, UPCOMING_COUNT);
  const missed = notStarted.filter((session) => session.date < today()).toReversed();
  const running = trainings.filter((training) => training.finishedAt === null);
  const finished = trainings.filter((training) => training.finishedAt !== null);

  return (
    <>
      <PageTitle>Training</PageTitle>
      <BackupReminder settings={settings} />
      {running.length > 0 && (
        <Panel title="Läuft gerade">
          {running.map((training) => (
            <a
              key={training.id}
              href={`#/training/${training.id}`}
              className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-accent px-4 text-on-accent"
            >
              <span className="font-semibold">{training.name} fortsetzen</span>
              <span className="text-sm">{formatDate(training.date)}</span>
            </a>
          ))}
        </Panel>
      )}
      <Panel title="Als Nächstes">
        {upcoming.length === 0 && (
          <p>
            Kein Training geplant.{" "}
            <a href="#/plaene/neu" className="text-accent underline underline-offset-2">
              Plan erstellen
            </a>
          </p>
        )}
        {upcoming.map((session, index) => (
          <PlannedCard
            key={session.id}
            session={session}
            plans={plans}
            exercises={exercises}
            isPrimary={index === 0 && running.length === 0}
          />
        ))}
      </Panel>
      <Button
        className="mb-5 w-full"
        onClick={() => void openTraining(repositories.trainings.startFree(today()))}
      >
        Freies Training starten
      </Button>
      {missed.length > 0 && (
        <details className="mb-5 rounded-xl border border-line bg-surface px-4">
          <summary className="flex min-h-14 cursor-pointer items-center font-semibold">
            Nicht absolviert ({missed.length})
          </summary>
          <div className="space-y-4 pb-4">
            {missed.map((session) => (
              <PlannedCard key={session.id} session={session} plans={plans} exercises={exercises} />
            ))}
          </div>
        </details>
      )}
      {finished.length > 0 && (
        <Panel title="Absolviert">
          <ul className="divide-y divide-line">
            {finished.map((training) => (
              <li key={training.id}>
                <a
                  href={`#/training/${training.id}`}
                  className="flex min-h-12 items-center justify-between gap-3"
                >
                  <span className="font-medium">{training.name}</span>
                  <span className="text-sm text-muted">{formatDate(training.date)}</span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

interface PlannedCardProps {
  session: PlannedSessionRecord;
  plans: PlanRecord[];
  exercises: ExerciseRecord[];
  isPrimary?: boolean;
}

function PlannedCard({ session, plans, exercises, isPrimary = false }: PlannedCardProps) {
  const plan = plans.find((candidate) => candidate.id === session.planId);
  const day = findDay(plan?.revisions[session.revision]?.days ?? [], session.dayId);
  const names = session.exercises.map(
    (planned) => exercises.find((exercise) => exercise.id === planned.exerciseId)?.name,
  );
  return (
    <div className="border-t border-line pt-3 first:border-0 first:pt-0">
      <p className="font-semibold">{day?.name}</p>
      <p className="text-sm text-muted">
        {session.date === today() ? "Heute" : WEEKDAYS[weekdayOf(session.date)]},{" "}
        {formatDate(session.date)}, {plan?.name}, Woche {session.week + 1}
      </p>
      <p className="mt-1 mb-2">{names.join(", ")}</p>
      <TrainingLink plannedSessionId={session.id} training={undefined} isPrimary={isPrimary} />
    </div>
  );
}
