import { useState } from "react";
import { isSetComplete, repositories } from "../../data/repositories";
import type {
  ExerciseRecord,
  Feeling,
  LoggedSessionRecord,
  LoggedSetRecord,
} from "../../data/schema";
import { formatKg } from "../../engine/format";
import { Button } from "../../ui/Button";
import { Panel } from "../../ui/layout";
import { Stepper } from "../../ui/Stepper";
import { FEELINGS } from "./feelings";

interface SimpleExerciseProps {
  training: LoggedSessionRecord;
  exercise: ExerciseRecord;
  sets: LoggedSetRecord[];
  onRemove: () => void;
}

/** Einfaches Tracking: die ganze Übung auf einen Blick und danach eine Bewertung. */
export function SimpleExercise({ training, exercise, sets, onRemove }: SimpleExerciseProps) {
  const workSets = sets.filter((set) => !set.isWarmup);
  const lastSet = workSets.at(-1);
  const isPlanned = sets.some((set) => set.isPlanned);
  const feeling =
    training.feedback?.find((entry) => entry.exerciseId === exercise.id)?.feeling ?? null;
  const isSkipped = workSets.length > 0 && workSets.every((set) => set.status === "skipped");
  const shownSets = isSkipped ? workSets : workSets.filter((set) => set.status !== "skipped");
  const skippedCount = workSets.length - shownSets.length;
  const isComplete = workSets.length > 0 && workSets.every(isSetComplete);
  // Ohne Plan fehlen Sollwerte. Gleiche offene Sätze lassen sich gemeinsam eintragen.
  const canEditTogether =
    !isPlanned && feeling === null && workSets.length > 0 && haveSameOpenValues(workSets);

  const rate = (choice: Feeling) =>
    void repositories.trainings.rateExercise(
      training.id,
      exercise.id,
      choice === feeling ? null : choice,
    );

  return (
    <Panel title={exercise.unilateral ? `${exercise.name} (pro Seite)` : exercise.name}>
      {canEditTogether ? (
        <SharedValues sets={workSets} exercise={exercise} />
      ) : (
        <SetOverview sets={shownSets} usesBodyweight={exercise.bodyweightFactor > 0} />
      )}
      {isSkipped && <p className="text-muted">Ausgelassen</p>}
      {!isSkipped && skippedCount > 0 && (
        <p className="text-muted">
          {skippedCount} {skippedCount === 1 ? "Satz" : "Sätze"} ausgelassen
        </p>
      )}
      {!isPlanned && feeling === null && (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => void repositories.trainings.addSet(training.id, exercise.id, false)}
          >
            Satz hinzufügen
          </Button>
          {lastSet && workSets.length > 1 && (
            <Button onClick={() => void repositories.trainings.removeSet(lastSet.id)}>
              Satz entfernen
            </Button>
          )}
          <Button variant="danger" onClick={onRemove}>
            Übung entfernen
          </Button>
        </div>
      )}
      <fieldset>
        <legend className="mb-2 font-medium">Übung fertig? So hat sie sich angefühlt:</legend>
        <div className="grid grid-cols-3 gap-2">
          {FEELINGS.map(({ id, label, fill, border }) => {
            const isChosen = feeling === id;
            const isFilled = feeling === null || isChosen;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isChosen}
                disabled={!isComplete}
                className={`min-h-16 rounded-lg border-2 px-1 font-semibold disabled:opacity-50 ${border} ${
                  isFilled ? `${fill} text-on-feeling` : "bg-surface"
                }`}
                onClick={() => rate(id)}
              >
                {isChosen && <span aria-hidden>✓ </span>}
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      {!isComplete && (
        <p className="text-sm text-muted">
          {canEditTogether
            ? "Trage zuerst Gewicht und Wiederholungen ein."
            : "Bei mindestens einem Satz fehlen Werte. Du kannst sie unter „Präziseres Tracking“ eintragen."}
        </p>
      )}
      {feeling !== null && (
        <p className="text-sm text-muted">
          Gespeichert. Tippe noch einmal darauf, um es zurückzunehmen.
        </p>
      )}
    </Panel>
  );
}

function haveSameOpenValues(sets: LoggedSetRecord[]): boolean {
  return sets.every(
    (set) =>
      set.status === "open" &&
      set.externalLoadKg === sets[0]?.externalLoadKg &&
      set.reps === sets[0]?.reps,
  );
}

interface SetOverviewProps {
  sets: LoggedSetRecord[];
  usesBodyweight: boolean;
}

/** Gewicht groß, darunter die Wiederholungen aller Sätze mit diesem Gewicht. */
function SetOverview({ sets, usesBodyweight }: SetOverviewProps) {
  const groups: { weightKg: number | null; reps: (number | null)[] }[] = [];
  for (const { externalLoadKg, reps } of sets) {
    const last = groups.at(-1);
    if (last && last.weightKg === externalLoadKg) last.reps.push(reps);
    else groups.push({ weightKg: externalLoadKg, reps: [reps] });
  }
  return (
    <ul className="space-y-2">
      {groups.map(({ weightKg, reps }, index) => (
        <li key={index}>
          <p className="text-3xl font-bold">
            {weightKg === null ? "– kg" : `${usesBodyweight ? "+" : ""}${formatKg(weightKg)}`}
          </p>
          <p className="text-lg">
            {reps.length} {reps.length === 1 ? "Satz" : "Sätze"}:{" "}
            {reps.map((count) => count ?? "–").join(" / ")} Wiederholungen
          </p>
        </li>
      ))}
    </ul>
  );
}

interface SharedValuesProps {
  sets: LoggedSetRecord[];
  exercise: ExerciseRecord;
}

/** Gewicht und Wiederholungen für alle Sätze zugleich. Jede Änderung wird sofort gespeichert. */
function SharedValues({ sets, exercise }: SharedValuesProps) {
  // Eigener Stand, damit beim Tippen nichts springt, während die Datenbank speichert.
  const [values, setValues] = useState(() => ({
    externalLoadKg: sets[0]?.externalLoadKg ?? null,
    reps: sets[0]?.reps ?? null,
  }));
  const change = (changes: Partial<typeof values>) => {
    setValues((current) => ({ ...current, ...changes }));
    void repositories.trainings.updateSets(
      sets.map((set) => set.id),
      changes,
    );
  };
  const { externalLoadKg, reps } = values;
  return (
    <>
      <p className="text-lg">
        {sets.length} {sets.length === 1 ? "Satz" : "Sätze"} mit jeweils:
      </p>
      <Stepper
        label={exercise.bodyweightFactor > 0 ? "Zusatzgewicht" : "Gewicht"}
        unit="kg"
        step={exercise.weightStepKg}
        value={externalLoadKg}
        error={
          externalLoadKg !== null && externalLoadKg < 0
            ? "Das Gewicht darf nicht negativ sein."
            : undefined
        }
        onChange={(value) => change({ externalLoadKg: value })}
      />
      <Stepper
        label="Wiederholungen"
        unit="Wdh."
        step={1}
        value={reps}
        error={
          reps !== null && (reps < 0 || !Number.isInteger(reps))
            ? "Gib eine ganze Zahl ab 0 ein."
            : undefined
        }
        onChange={(value) => change({ reps: value })}
      />
    </>
  );
}
