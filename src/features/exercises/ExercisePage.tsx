import { useState } from "react";
import { formatDate } from "../../data/dates";
import { repositories } from "../../data/repositories";
import { useLive } from "../../data/useLive";
import { Button } from "../../ui/Button";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { navigate } from "../../ui/useHashRoute";
import { ExerciseForm, type ExerciseValues } from "./ExerciseForm";
import { describeOrm, OrmForm } from "./OrmForm";

const BACK = { href: "#/uebungen", label: "Übungen" };

const EMPTY_EXERCISE: ExerciseValues = {
  name: "",
  curveId: "general",
  weightStepKg: 2.5,
  bodyweightFactor: 0,
  unilateral: false,
  yearlyOrmGain: null,
  muscleShares: {},
};

export function NewExercisePage() {
  const exercises = useLive(repositories.exercises.list);
  if (!exercises) return <Loading />;
  return (
    <>
      <PageTitle back={BACK}>Neue Übung</PageTitle>
      <Panel>
        <ExerciseForm
          initial={EMPTY_EXERCISE}
          knownMuscles={exercises.flatMap((exercise) => Object.keys(exercise.muscleShares))}
          submitLabel="Übung anlegen"
          onSubmit={(values) =>
            void repositories.exercises
              .add({ ...values, archived: false })
              .then((id) => navigate(`/uebungen/${id}`))
          }
        />
      </Panel>
    </>
  );
}

export function ExercisePage({ exerciseId }: { exerciseId: string }) {
  const user = useLive(repositories.users.current);
  const settings = useLive(repositories.settings.current);
  const exercises = useLive(repositories.exercises.list);
  const orms = useLive(repositories.orms.list);
  const [isSaved, setIsSaved] = useState(false);
  if (!user || !settings || !exercises || !orms) return <Loading />;

  const exercise = exercises.find((candidate) => candidate.id === exerciseId);
  if (!exercise) return <PageTitle back={BACK}>Diese Übung gibt es nicht</PageTitle>;
  const history = orms.filter((entry) => entry.exerciseId === exerciseId);

  return (
    <>
      <PageTitle back={BACK}>{exercise.name}</PageTitle>
      <Panel title="ORM">
        {history.length > 0 && (
          <ul>
            {history.map((entry, index) => (
              <li
                key={entry.id}
                className={`flex justify-between gap-3 border-b border-line py-2 ${index === 0 ? "font-semibold" : ""}`}
              >
                <span>
                  {formatDate(entry.date)}
                  <span className="block text-sm font-normal text-muted">
                    {entry.origin === "tested" ? "getestet" : "geschätzt"}
                    {index === 0 && ", aktueller Wert"}
                  </span>
                </span>
                <span className="text-right">{describeOrm(entry.ormKg, entry.bodyLoadKg)}</span>
              </li>
            ))}
          </ul>
        )}
        <OrmForm
          exercise={exercise}
          user={user}
          accurateUpToReps={settings.estimateAccurateUpToReps}
        />
      </Panel>
      <Panel title="Eigenschaften">
        <p className="text-sm text-muted">
          Änderungen gelten für neue Pläne. Einen bestehenden Plan berechnest du über „Plan ändern“ neu.
        </p>
        <ExerciseForm
          initial={exercise}
          knownMuscles={exercises.flatMap((other) => Object.keys(other.muscleShares))}
          submitLabel="Eigenschaften speichern"
          onSubmit={(values) =>
            void repositories.exercises.update(exercise.id, values).then(() => setIsSaved(true))
          }
        />
        <p role="status" className="text-accent">
          {isSaved && "Eigenschaften gespeichert"}
        </p>
      </Panel>
      <Button
        onClick={() =>
          void repositories.exercises.update(exercise.id, { archived: !exercise.archived })
        }
      >
        {exercise.archived ? "Übung wieder einblenden" : "Übung ausblenden"}
      </Button>
    </>
  );
}
