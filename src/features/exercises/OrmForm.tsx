import { useState } from "react";
import { isIsoDate, today } from "../../data/dates";
import { latestBodyweight, repositories } from "../../data/repositories";
import type { ExerciseRecord, OrmOrigin, UserRecord } from "../../data/schema";
import { formatKg, formatNumber, formatPercent } from "../../engine/format";
import { estimateOrm } from "../../engine/formulas/f9EstimateOrm";
import { Button } from "../../ui/Button";
import { Choice, NumberField, TextField } from "../../ui/fields";
import { Notice } from "../../ui/layout";
import { InfoButton } from "../sources/InfoButton";

/** Nur zum Speichern gerundet, damit im Verlauf keine endlosen Nachkommastellen stehen. */
const ESTIMATE_DECIMALS = 1;

interface OrmFormProps {
  exercise: ExerciseRecord;
  user: UserRecord;
  accurateUpToReps: number;
  onSaved?: () => void;
}

export function OrmForm({ exercise, user, accurateUpToReps, onSaved }: OrmFormProps) {
  const usesBodyweight = exercise.bodyweightFactor > 0;
  const [origin, setOrigin] = useState<OrmOrigin>("tested");
  // undefined = noch nicht angefasst, dann gilt das gespeicherte Körpergewicht.
  const [typedBodyweight, setBodyweight] = useState<number | null | undefined>(undefined);
  const bodyweight = typedBodyweight === undefined ? latestBodyweight(user) : typedBodyweight;
  const [weight, setWeight] = useState<number | null>(null);
  const [reps, setReps] = useState<number | null>(null);
  const [date, setDate] = useState(today);

  const bodyweightValid = !usesBodyweight || (bodyweight !== null && bodyweight > 0);
  const bodyLoadKg = usesBodyweight ? exercise.bodyweightFactor * (bodyweight ?? 0) : 0;
  const loadKg = bodyLoadKg + (weight ?? 0);
  // Bei Klimmzügen ist 0 kg Zusatzgewicht erlaubt, sonst muss das Gewicht über 0 liegen.
  const loadValid = weight !== null && weight >= 0 && loadKg > 0 && bodyweightValid;

  const estimate =
    origin === "estimated" && loadValid && reps !== null && reps >= 1
      ? estimateOrm({ curveId: exercise.curveId, loadKg, maxReps: reps, accurateUpToReps })
      : null;
  const ormKg =
    origin === "tested" ? (loadValid ? loadKg : null) : estimate && roundEstimate(estimate.ormKg);
  const canSave = ormKg !== null && isIsoDate(date);

  async function save() {
    if (ormKg === null) return;
    if (usesBodyweight && bodyweight !== null && bodyweight !== latestBodyweight(user)) {
      await repositories.users.addBodyweight({ date, kg: bodyweight });
    }
    await repositories.orms.add({ exerciseId: exercise.id, ormKg, date, origin, bodyLoadKg });
    setWeight(null);
    setReps(null);
    onSaved?.();
  }

  const weightLabel = usesBodyweight ? "Zusatzgewicht" : "Gewicht";
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) void save();
      }}
    >
      <Choice
        legend="Wie bestimmst du dein ORM?"
        value={origin}
        onChange={setOrigin}
        options={[
          { value: "tested", label: "Getestet" },
          { value: "estimated", label: "Schätzen" },
        ]}
      />
      {usesBodyweight && (
        <NumberField label="Körpergewicht" unit="kg" value={bodyweight} onChange={setBodyweight} />
      )}
      <NumberField
        label={origin === "tested" ? `${weightLabel} für 1 Wiederholung` : weightLabel}
        unit="kg"
        value={weight}
        onChange={setWeight}
        error={weight !== null && weight < 0 ? "Das Gewicht darf nicht negativ sein." : undefined}
        hint={weightHint(exercise)}
      />
      {origin === "estimated" && (
        <NumberField
          label="Maximal geschaffte Wiederholungen"
          unit="Wdh."
          value={reps}
          onChange={setReps}
          error={reps !== null && reps < 1 ? "Gib mindestens 1 Wiederholung ein." : undefined}
          hint="Der Satz ging bis zum Muskelversagen."
        />
      )}
      {estimate && reps !== null && (
        <>
          <InfoButton
            title="Geschätztes ORM"
            explanation={{
              formulaIds: ["F9", "F1"],
              steps: [
                `${formatNumber(reps)} Wiederholungen entsprechen im Mittel ${formatPercent(estimate.intensity, 2)} des ORM`,
                `${formatKg(loadKg)} / ${formatPercent(estimate.intensity, 2)} = ${formatKg(estimate.ormKg)}`,
              ],
            }}
          >
            <span className="text-lg font-semibold">
              Vorschlag: {describeOrm(roundEstimate(estimate.ormKg), bodyLoadKg)}
            </span>
          </InfoButton>
          {estimate.lowAccuracy && (
            <Notice
              messages={[
                `Bei mehr als ${formatNumber(accurateUpToReps)} Wiederholungen ist die Schätzung ungenauer.`,
              ]}
            />
          )}
        </>
      )}
      <TextField label="Datum" type="date" value={date} onChange={setDate} />
      <Button type="submit" variant="primary" disabled={!canSave}>
        {origin === "tested" ? "ORM speichern" : "Vorschlag als ORM speichern"}
      </Button>
    </form>
  );
}

function roundEstimate(ormKg: number): number {
  return Number(ormKg.toFixed(ESTIMATE_DECIMALS));
}

/** Bei Klimmzügen steht das Zusatzgewicht vorn, die Systemlast dahinter. */
export function describeOrm(ormKg: number, bodyLoadKg: number): string {
  if (bodyLoadKg === 0) return formatKg(ormKg);
  const external = ormKg - bodyLoadKg;
  const sign = external < 0 ? "−" : "+";
  return `${sign}${formatKg(Math.abs(external))} (gesamt ${formatKg(ormKg)})`;
}

function weightHint(exercise: ExerciseRecord): string {
  if (exercise.unilateral) {
    return "Gilt pro Seite: das Gewicht, das ein Bein oder Arm in einem Satz bewegt.";
  }
  if (exercise.bodyweightFactor > 0) return "Ohne Zusatzgewicht trägst du 0 ein.";
  return "Bei Kurzhanteln: Gesamtgewicht beider Hanteln.";
}
