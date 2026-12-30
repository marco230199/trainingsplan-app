import { useState } from "react";
import type { ExerciseRecord } from "../../data/schema";
import { REP_CURVES, type RepCurveId } from "../../engine/formulas/repCurves";
import type { MuscleShares } from "../../engine/types";
import { Button } from "../../ui/Button";
import { NumberField, SelectField, TextField } from "../../ui/fields";

export type ExerciseValues = Pick<
  ExerciseRecord,
  | "name"
  | "curveId"
  | "weightStepKg"
  | "bodyweightFactor"
  | "unilateral"
  | "yearlyOrmGain"
  | "muscleShares"
>;

const CURVE_OPTIONS = Object.values(REP_CURVES).map((curve) => ({
  value: curve.id,
  label: curve.name,
}));

const SHARE_OPTIONS = [
  { value: "0", label: "nicht" },
  { value: "0.5", label: "indirekt (½)" },
  { value: "1", label: "direkt (1)" },
] as const;

type ShareOption = (typeof SHARE_OPTIONS)[number]["value"];

interface ExerciseFormProps {
  initial: ExerciseValues;
  /** Muskelgruppen, die schon bei irgendeiner Übung vorkommen. */
  knownMuscles: string[];
  submitLabel: string;
  onSubmit: (values: ExerciseValues) => void;
}

export function ExerciseForm({ initial, knownMuscles, submitLabel, onSubmit }: ExerciseFormProps) {
  const [name, setName] = useState(initial.name);
  const [curveId, setCurveId] = useState<RepCurveId>(initial.curveId);
  const [step, setStep] = useState<number | null>(initial.weightStepKg);
  const [factor, setFactor] = useState<number | null>(initial.bodyweightFactor);
  const [unilateral, setUnilateral] = useState(initial.unilateral);
  const [gain, setGain] = useState<number | null>(initial.yearlyOrmGain);
  const [muscles, setMuscles] = useState<MuscleShares>(initial.muscleShares);
  const [newMuscle, setNewMuscle] = useState("");

  const muscleNames = [...new Set([...knownMuscles, ...Object.keys(muscles)])].sort((a, b) =>
    a.localeCompare(b, "de"),
  );
  const stepValid = step !== null && step > 0;
  const factorValid = factor !== null && factor >= 0;
  const canSave = name.trim() !== "" && stepValid && factorValid;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!stepValid || !factorValid || !canSave) return;
        onSubmit({
          name: name.trim(),
          curveId,
          weightStepKg: step,
          bodyweightFactor: factor,
          unilateral,
          yearlyOrmGain: gain,
          muscleShares: Object.fromEntries(
            Object.entries(muscles).filter(([, share]) => share > 0),
          ),
        });
      }}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="Wiederholungskurve"
        value={curveId}
        options={CURVE_OPTIONS}
        onChange={setCurveId}
        hint="Die allgemeine Kurve passt für die meisten Übungen außer Bankdrücken."
      />
      <NumberField
        label="Gewichtsschritt"
        unit="kg"
        value={step}
        onChange={setStep}
        error={stepValid ? undefined : "Gib einen Wert über 0 ein."}
        hint="Kleinste Stufe, die deine Ausstattung zulässt."
      />
      <NumberField
        label="Körpergewicht-Faktor"
        value={factor}
        onChange={setFactor}
        error={factorValid ? undefined : "Gib 0 oder einen höheren Wert ein."}
        hint="Anteil des Körpergewichts, der zur Last zählt. Klimmzüge: 1, Bankdrücken: 0."
      />
      <NumberField
        label="Eigener ORM-Zuwachs im ersten Jahr"
        unit="%"
        isPercent
        value={gain}
        onChange={setGain}
        hint="Leer lassen, um den Wert aus den Planparametern zu nutzen."
      />
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={unilateral}
          onChange={(event) => setUnilateral(event.target.checked)}
        />
        Einseitig: alle Angaben gelten pro Seite
      </label>

      <fieldset>
        <legend className="font-medium">Muskelgruppen</legend>
        <p className="mb-2 text-sm text-muted">
          Die Zuordnung ist eine Annahme. Sie bestimmt nur, wann ein Hinweis auf viele Sätze
          erscheint.
        </p>
        <ul>
          {muscleNames.map((muscle) => (
            <li key={muscle}>
              <label className="flex items-center justify-between gap-3 border-t border-line py-1.5">
                {muscle}
                <select
                  className="control max-w-40"
                  value={toShareOption(muscles[muscle] ?? 0)}
                  onChange={(event) =>
                    setMuscles({ ...muscles, [muscle]: Number(event.target.value) })
                  }
                >
                  {SHARE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-end gap-2">
          <div className="flex-1">
            <TextField label="Weitere Muskelgruppe" value={newMuscle} onChange={setNewMuscle} />
          </div>
          <Button
            className="mb-1"
            disabled={newMuscle.trim() === ""}
            onClick={() => {
              setMuscles({ ...muscles, [newMuscle.trim()]: 1 });
              setNewMuscle("");
            }}
          >
            Hinzufügen
          </Button>
        </div>
      </fieldset>

      <Button type="submit" variant="primary" disabled={!canSave}>
        {submitLabel}
      </Button>
    </form>
  );
}

function toShareOption(share: number): ShareOption {
  return SHARE_OPTIONS.find((option) => Number(option.value) === share)?.value ?? "0";
}
