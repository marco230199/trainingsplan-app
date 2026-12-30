import { formatDate } from "../../data/dates";
import { currentOrms, repositories } from "../../data/repositories";
import type { ExerciseRecord, OrmEntryRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { formatKg } from "../../engine/format";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { BodyweightForm } from "./BodyweightForm";
import { describeOrm } from "./OrmForm";

export function ExercisesPage() {
  const user = useLive(repositories.users.current);
  const exercises = useLive(repositories.exercises.list);
  const orms = useLive(repositories.orms.list);
  if (!user || !exercises || !orms) return <Loading />;

  const ormByExercise = currentOrms(orms);
  const active = exercises.filter((exercise) => !exercise.archived);
  const archived = exercises.filter((exercise) => exercise.archived);

  return (
    <>
      <PageTitle>Übungen</PageTitle>
      <ExerciseList exercises={active} orms={ormByExercise} />
      <a
        href="#/uebungen/neu"
        className="mb-5 flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface font-medium"
      >
        Neue Übung anlegen
      </a>
      <Panel title="Körpergewicht">
        <BodyweightForm user={user} />
      </Panel>
      {archived.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-accent">
            Ausgeblendete Übungen ({archived.length})
          </summary>
          <ExerciseList exercises={archived} orms={ormByExercise} />
        </details>
      )}
    </>
  );
}

function ExerciseList({
  exercises,
  orms,
}: {
  exercises: ExerciseRecord[];
  orms: Map<string, OrmEntryRecord>;
}) {
  return (
    <ul className="mb-4 divide-y divide-line rounded-xl border border-line bg-surface">
      {exercises.map((exercise) => {
        const orm = orms.get(exercise.id);
        return (
          <li key={exercise.id}>
            <a
              href={`#/uebungen/${exercise.id}`}
              className="flex min-h-14 items-center justify-between gap-3 px-4 py-2"
            >
              <span className="font-medium">
                {exercise.name}
                <span className="block text-sm font-normal text-muted">
                  Schritte: {formatKg(exercise.weightStepKg)}
                </span>
              </span>
              {orm ? (
                <span className="text-right">
                  {describeOrm(orm.ormKg, orm.bodyLoadKg)}
                  <span className="block text-sm text-muted">{formatDate(orm.date)}</span>
                </span>
              ) : (
                <span className="text-accent">ORM eintragen</span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
