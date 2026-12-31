import { useCallback, useState } from "react";
import { isIsoDate } from "../../data/dates";
import { latestBodyweight, repositories } from "../../data/repositories";
import type {
  ExerciseRecord,
  LoggedSessionRecord,
  LoggedSetRecord,
  SettingsRecord,
  UserRecord,
} from "../../data/schema";
import { useLive } from "../../data/useLive";
import { formatKg, formatNumber } from "../../engine/format";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/fields";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { navigate } from "../../ui/useHashRoute";
import { BodyweightForm } from "../exercises/BodyweightForm";
import { paramsFor } from "../settings/paramsFor";
import { InfoButton } from "../sources/InfoButton";
import { PerformedSummaryLine } from "./PerformedSummaryLine";
import { SetEditor } from "./SetEditor";
import { SimpleExercise } from "./SimpleExercise";

const BACK = { href: "#/training", label: "Training" };
const SECONDS_PER_MINUTE = 60;

export function TrainingPage({ trainingId }: { trainingId: string }) {
  const training = useLive(useCallback(() => repositories.trainings.get(trainingId), [trainingId]));
  const sets = useLive(useCallback(() => repositories.trainings.sets(trainingId), [trainingId]));
  const restSeconds = useLive(useCallback(() => plannedRest(trainingId), [trainingId]));
  const exercises = useLive(repositories.exercises.list);
  const settings = useLive(repositories.settings.current);
  const user = useLive(repositories.users.current);
  if (
    training === undefined ||
    !sets ||
    restSeconds === undefined ||
    !exercises ||
    !settings ||
    !user
  ) {
    return <Loading />;
  }
  if (training === null) return <PageTitle back={BACK}>Dieses Training gibt es nicht</PageTitle>;
  return (
    <TrainingView
      training={training}
      sets={sets}
      restSeconds={restSeconds ?? defaultRest(settings)}
      exercises={exercises}
      user={user}
      isPrecise={settings.preciseTracking ?? false}
    />
  );
}

/** Pause aus den Parametern des Plans. null = freies Training. */
async function plannedRest(trainingId: string): Promise<number | null> {
  const training = await repositories.trainings.get(trainingId);
  if (!training || training.plannedSessionId === null) return null;
  const sessions = await repositories.plans.allSessions();
  const session = sessions.find((candidate) => candidate.id === training.plannedSessionId);
  const plan = session && (await repositories.plans.get(session.planId));
  return plan?.revisions[session?.revision ?? 0]?.params.restSeconds ?? null;
}

function defaultRest(settings: SettingsRecord): number {
  return paramsFor(BASE_PARAMS, settings).restSeconds ?? 0;
}

interface TrainingViewProps {
  training: LoggedSessionRecord;
  sets: LoggedSetRecord[];
  restSeconds: number;
  exercises: ExerciseRecord[];
  user: UserRecord;
  /** Jeder Satz einzeln statt einer Bewertung je Übung. */
  isPrecise: boolean;
}

function TrainingView({
  training,
  sets,
  restSeconds,
  exercises,
  user,
  isPrecise,
}: TrainingViewProps) {
  // null = automatisch der erste offene Satz.
  const [chosenSetId, setChosenSetId] = useState<string | null>(null);
  const isFinished = training.finishedAt !== null;
  const setsByExercise = training.exerciseIds.map((exerciseId) => ({
    exerciseId,
    sets: sets.filter((set) => set.exerciseId === exerciseId),
  }));
  const ordered = setsByExercise.flatMap((group) => group.sets);
  const firstOpenId = ordered.find((set) => set.status === "open")?.id ?? null;
  const activeSetId = chosenSetId ?? (isFinished ? null : firstOpenId);
  // Beim einfachen Tracking zählen ganze Übungen, sonst einzelne Sätze.
  const openCount = isPrecise
    ? ordered.filter((set) => set.status === "open").length
    : setsByExercise.filter((group) =>
        group.sets.some((set) => set.status === "open" && !set.isWarmup),
      ).length;

  function removeExercise(exerciseId: string) {
    const hasDone = ordered.some((set) => set.exerciseId === exerciseId && set.status === "done");
    if (hasDone && !window.confirm("Übung mit allen eingetragenen Sätzen entfernen?")) return;
    void repositories.trainings.removeExercise(training.id, exerciseId);
  }

  function finish() {
    const [one, many] = isPrecise ? ["Satz", "Sätze"] : ["Übung", "Übungen"];
    const question = `${openCount} ${openCount === 1 ? `${one} ist` : `${many} sind`} noch offen und ${openCount === 1 ? "gilt" : "gelten"} dann als ausgelassen. Training beenden?`;
    if (openCount > 0 && !window.confirm(question)) return;
    void repositories.trainings.finish(training.id).then(() => navigate("/training"));
  }

  return (
    <>
      <PageTitle back={BACK}>{training.name}</PageTitle>
      <TrainingDate training={training} />
      <InfoButton
        title="Pause zwischen den Sätzen"
        explanation={{ formulaIds: ["F7"], steps: [] }}
        className="mb-2"
      >
        Empfohlene Pause: {formatRest(restSeconds)}
      </InfoButton>

      <Button
        className="mb-5 w-full"
        onClick={() => void repositories.settings.update({ preciseTracking: !isPrecise })}
      >
        {isPrecise ? "Einfaches Tracking" : "Präziseres Tracking"}
      </Button>

      {setsByExercise.map((group) => {
        const exercise = exercises.find(({ id }) => id === group.exerciseId);
        return isPrecise ? (
          <ExerciseBlock
            key={group.exerciseId}
            exercise={exercise}
            sets={group.sets}
            activeSetId={activeSetId}
            onActivate={setChosenSetId}
            onAddSet={(isWarmup) =>
              void repositories.trainings
                .addSet(training.id, group.exerciseId, isWarmup)
                .then(setChosenSetId)
            }
            onRemove={() => removeExercise(group.exerciseId)}
          />
        ) : (
          exercise && (
            <SimpleExercise
              key={group.exerciseId}
              training={training}
              exercise={exercise}
              sets={group.sets}
              onRemove={() => removeExercise(group.exerciseId)}
            />
          )
        );
      })}

      <AddExercise training={training} exercises={exercises} user={user} />

      {!isFinished && (
        <Button
          variant="primary"
          className="mb-5 min-h-14 w-full text-lg"
          disabled={ordered.length === 0}
          onClick={finish}
        >
          Training beenden
        </Button>
      )}
      <TrainingDetails training={training} />
    </>
  );
}

function formatRest(seconds: number): string {
  return seconds % SECONDS_PER_MINUTE === 0
    ? `${seconds / SECONDS_PER_MINUTE} min`
    : `${formatNumber(seconds)} s`;
}

interface ExerciseBlockProps {
  exercise: ExerciseRecord | undefined;
  sets: LoggedSetRecord[];
  activeSetId: string | null;
  onActivate: (setId: string | null) => void;
  onAddSet: (isWarmup: boolean) => void;
  onRemove: () => void;
}

function ExerciseBlock({
  exercise,
  sets,
  activeSetId,
  onActivate,
  onAddSet,
  onRemove,
}: ExerciseBlockProps) {
  if (!exercise) return null;
  const usesBodyweight = exercise.bodyweightFactor > 0;
  const isPlanned = sets.some((set) => set.isPlanned);
  return (
    <Panel title={exercise.unilateral ? `${exercise.name} (pro Seite)` : exercise.name}>
      <ol className="space-y-1">
        {sets.map((set, index) => (
          <li key={set.id}>
            {set.id === activeSetId ? (
              <>
                <p className="mb-1 font-semibold">{setName(sets, index)}</p>
                <SetEditor
                  set={set}
                  weightLabel={usesBodyweight ? "Zusatzgewicht" : "Gewicht"}
                  weightStepKg={exercise.weightStepKg}
                  onClose={() => onActivate(null)}
                />
              </>
            ) : (
              <SetRow
                set={set}
                name={setName(sets, index)}
                usesBodyweight={usesBodyweight}
                onOpen={() => onActivate(set.id)}
              />
            )}
          </li>
        ))}
      </ol>
      <PerformedSummaryLine sets={sets} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => onAddSet(false)}>Satz hinzufügen</Button>
        <Button onClick={() => onAddSet(true)}>Aufwärmsatz</Button>
        {!isPlanned && (
          <Button variant="danger" onClick={onRemove}>
            Übung entfernen
          </Button>
        )}
      </div>
    </Panel>
  );
}

/** Aufwärmsätze zählen getrennt, damit "Satz 1" der erste Arbeitssatz ist. */
function setName(sets: LoggedSetRecord[], index: number): string {
  const isWarmup = sets[index]?.isWarmup ?? false;
  const position = sets.slice(0, index + 1).filter((set) => set.isWarmup === isWarmup).length;
  return `${isWarmup ? "Aufwärmsatz" : "Satz"} ${position}`;
}

interface SetRowProps {
  set: LoggedSetRecord;
  name: string;
  usesBodyweight: boolean;
  onOpen: () => void;
}

const STATUS_MARKS = { open: "", done: "✓", skipped: "ausgelassen" } as const;

function SetRow({ set, name, usesBodyweight, onOpen }: SetRowProps) {
  const weight =
    set.externalLoadKg === null
      ? "– kg"
      : `${usesBodyweight ? "+" : ""}${formatKg(set.externalLoadKg)}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex min-h-12 w-full items-center gap-3 border-b border-line text-left ${
        set.status === "skipped" ? "text-muted" : ""
      }`}
    >
      <span className="flex-1 text-sm text-muted">{name}</span>
      <span className={set.status === "done" ? "font-semibold" : ""}>
        {weight} × {set.reps ?? "–"}
        {set.rir !== null && <span className="font-normal text-muted"> (RIR {set.rir})</span>}
      </span>
      <span className="min-w-6 text-right font-semibold text-accent">
        {STATUS_MARKS[set.status]}
        {set.status === "done" && <span className="sr-only">erledigt</span>}
      </span>
    </button>
  );
}

interface AddExerciseProps {
  training: LoggedSessionRecord;
  exercises: ExerciseRecord[];
  user: UserRecord;
}

function AddExercise({ training, exercises, user }: AddExerciseProps) {
  const [needsBodyweight, setNeedsBodyweight] = useState(false);
  const available = exercises.filter(
    (exercise) => !exercise.archived && !training.exerciseIds.includes(exercise.id),
  );
  const hasBodyweight = latestBodyweight(user) !== null;
  if (available.length === 0) return null;

  return (
    <details
      open={training.exerciseIds.length === 0}
      className="mb-5 rounded-xl border border-line bg-surface px-4"
    >
      <summary className="flex min-h-14 cursor-pointer items-center font-semibold">
        Übung hinzufügen
      </summary>
      <div className="flex flex-wrap gap-2 pb-4">
        {available.map((exercise) => (
          <button
            key={exercise.id}
            type="button"
            className="min-h-11 rounded-full border border-line px-4"
            onClick={() => {
              if (exercise.bodyweightFactor > 0 && !hasBodyweight) setNeedsBodyweight(true);
              else void repositories.trainings.addExercise(training.id, exercise.id);
            }}
          >
            <span aria-hidden>+ </span>
            {exercise.name}
          </button>
        ))}
      </div>
      {needsBodyweight && !hasBodyweight && (
        <div className="pb-4">
          <p className="mb-3">Diese Übung rechnet mit deinem Körpergewicht. Trage es zuerst ein.</p>
          <BodyweightForm user={user} />
        </div>
      )}
    </details>
  );
}

/** Wird beim Start auf heute gesetzt und lässt sich ändern, z. B. für ein nachgetragenes Training. */
function TrainingDate({ training }: { training: LoggedSessionRecord }) {
  const [date, setDate] = useState(training.date);
  return (
    <div className="mb-2">
      <TextField
        label="Datum"
        type="date"
        value={date}
        onChange={(value) => {
          setDate(value);
          if (isIsoDate(value)) void repositories.trainings.update(training.id, { date: value });
        }}
      />
    </div>
  );
}

function TrainingDetails({ training }: { training: LoggedSessionRecord }) {
  const [name, setName] = useState(training.name);
  return (
    <details className="mb-5 rounded-xl border border-line bg-surface px-4">
      <summary className="flex min-h-14 cursor-pointer items-center font-semibold">
        Name, Löschen
      </summary>
      <div className="space-y-4 pb-4">
        <TextField
          label="Name"
          value={name}
          onChange={(value) => {
            setName(value);
            if (value.trim() !== "") {
              void repositories.trainings.update(training.id, { name: value.trim() });
            }
          }}
        />
        <Button
          variant="danger"
          onClick={() => {
            if (!window.confirm("Dieses Training mit allen Sätzen endgültig löschen?")) return;
            void repositories.trainings.remove(training.id).then(() => navigate("/training"));
          }}
        >
          Training löschen
        </Button>
      </div>
    </details>
  );
}
