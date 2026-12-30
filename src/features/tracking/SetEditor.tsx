import { useEffect, useRef, useState } from "react";
import { isSetComplete, repositories, type SetChanges } from "../../data/repositories";
import type { LoggedSetRecord } from "../../data/schema";
import { Button } from "../../ui/Button";
import { Stepper } from "../../ui/Stepper";

const RIR_CHOICES = [0, 1, 2, 3, 4, 5] as const;

interface SetEditorProps {
  set: LoggedSetRecord;
  weightLabel: string;
  weightStepKg: number;
  onClose: () => void;
}

/** Großer Bereich für einen Satz. Jede Änderung wird sofort gespeichert. */
export function SetEditor({ set, weightLabel, weightStepKg, onClose }: SetEditorProps) {
  // Eigener Stand, damit beim Tippen nichts springt, während die Datenbank speichert.
  const [values, setValues] = useState(() => ({
    externalLoadKg: set.externalLoadKg,
    reps: set.reps,
    rir: set.rir,
    isWarmup: set.isWarmup,
  }));
  // Der nächste Satz rückt ins Bild, damit "Satz fertig" ohne Scrollen erreichbar bleibt.
  const editorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Die Klammern sind nötig: Manche Browser geben hier etwas zurück, das React sonst aufrufen würde.
    editorRef.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const isComplete = isSetComplete({ ...values, bodyLoadKg: set.bodyLoadKg });

  const change = (changes: Partial<typeof values>) => {
    setValues((current) => ({ ...current, ...changes }));
    void repositories.trainings.updateSet(set.id, changes);
  };
  const close = (changes: SetChanges) =>
    void repositories.trainings.updateSet(set.id, changes).then(onClose);

  return (
    <div
      ref={editorRef}
      className="scroll-mt-10 scroll-mb-24 space-y-4 rounded-lg border-2 border-accent p-3"
    >
      <Stepper
        label={weightLabel}
        unit="kg"
        step={weightStepKg}
        value={values.externalLoadKg}
        error={
          values.externalLoadKg !== null && values.externalLoadKg < 0
            ? "Das Gewicht darf nicht negativ sein."
            : undefined
        }
        onChange={(externalLoadKg) => change({ externalLoadKg })}
      />
      <Stepper
        label="Wiederholungen"
        unit="Wdh."
        step={1}
        value={values.reps}
        error={
          values.reps !== null && (values.reps < 0 || !Number.isInteger(values.reps))
            ? "Gib eine ganze Zahl ab 0 ein."
            : undefined
        }
        onChange={(reps) => change({ reps })}
      />
      <fieldset>
        <legend className="mb-1 font-medium">Reserve (RIR), freiwillig</legend>
        <div className="grid grid-cols-6 gap-1">
          {RIR_CHOICES.map((rir) => (
            <button
              key={rir}
              type="button"
              aria-pressed={values.rir === rir}
              className="min-h-11 rounded-lg border border-line aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent"
              onClick={() => change({ rir: values.rir === rir ? null : rir })}
            >
              {rir}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={values.isWarmup}
          onChange={(event) => change({ isWarmup: event.target.checked })}
        />
        Aufwärmsatz, zählt nicht zum Volumen
      </label>
      <div className="flex gap-2">
        {set.isPlanned ? (
          <Button onClick={() => close({ status: "skipped" })}>Auslassen</Button>
        ) : (
          <Button onClick={() => void repositories.trainings.removeSet(set.id).then(onClose)}>
            Löschen
          </Button>
        )}
        <Button
          variant="primary"
          className="min-h-14 flex-1 text-lg"
          disabled={!isComplete}
          onClick={() => close({ status: "done" })}
        >
          Satz fertig
        </Button>
      </div>
    </div>
  );
}
