import { useState } from "react";
import { repositories } from "../../data/repositories";
import type { ExerciseRecord } from "../../data/schema";
import { NumberField } from "../../ui/fields";

/** Gewichtsschritt einer Übung. Gültige Werte werden sofort bei der Übung gespeichert. */
export function WeightStepField({ exercise }: { exercise: ExerciseRecord }) {
  const [stepKg, setStepKg] = useState<number | null>(exercise.weightStepKg);
  const isValid = stepKg !== null && stepKg > 0;
  return (
    <NumberField
      label="Gewichtsschritt"
      unit="kg"
      value={stepKg}
      error={isValid ? undefined : "Gib einen Wert über 0 ein."}
      hint="Kleinste Stufe, die deine Ausstattung zulässt. Gilt für alle neu berechneten Trainings dieser Übung."
      onChange={(value) => {
        setStepKg(value);
        if (value !== null && value > 0) {
          void repositories.exercises.update(exercise.id, { weightStepKg: value });
        }
      }}
    />
  );
}
