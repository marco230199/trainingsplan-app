import { formatDate } from "../../data/dates";
import type { ExerciseRecord, OrmEntryRecord, UserRecord } from "../../data/schema";
import { formatKg, formatNumber, formatPercent } from "../../engine/format";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { calculateStartVolume } from "../../engine/plan/generatePlan";
import type { StartVolume } from "../../engine/types";
import { Choice, NumberField } from "../../ui/fields";
import { Panel } from "../../ui/layout";
import { BodyweightForm } from "../exercises/BodyweightForm";
import { OrmForm } from "../exercises/OrmForm";
import { WeightStepField } from "../exercises/WeightStepField";
import { InfoButton } from "../sources/InfoButton";
import {
  AUTOMATIC_VOLUME,
  toEngineExercise,
  usedExercises,
  type PlanContext,
  type PlanDraft,
} from "./buildPlan";

const VOLUME_OPTIONS: readonly { value: StartVolume["kind"]; label: string }[] = [
  { value: "calculated", label: "Berechnet" },
  { value: "manual", label: "Eigener Wert" },
];

interface ExercisesStepProps {
  draft: PlanDraft;
  context: PlanContext;
  user: UserRecord;
  accurateUpToReps: number;
  /** Nur beim Ändern: Übungen, für die es ein anderes, neueres ORM gibt. */
  ormUpdates: Map<string, OrmUpdate>;
  onToggleLatestOrm: (exerciseId: string, useLatest: boolean) => void;
  onChange: (changes: Partial<PlanDraft>) => void;
}

export interface OrmUpdate {
  /** Prognose des bisherigen Plans für die Woche des neuen Eintrags. */
  forecastKg: number;
  entry: OrmEntryRecord;
  isUsed: boolean;
}

export function ExercisesStep({
  draft,
  context,
  user,
  accurateUpToReps,
  ormUpdates,
  onToggleLatestOrm,
  onChange,
}: ExercisesStepProps) {
  const used = usedExercises(draft, context.exercises);
  const needsBodyweight =
    context.bodyweightKg === null && used.some((exercise) => exercise.bodyweightFactor > 0);

  return (
    <>
      <p className="mb-4">
        Das Startvolumen gilt pro Übung und Training in der ersten Woche. Wie es
        sich danach ändert, legst du im Verlauf fest.
      </p>
      {needsBodyweight && (
        <Panel title="Körpergewicht">
          <BodyweightForm user={user} />
        </Panel>
      )}
      {used.map((exercise) => {
        const ormKg = context.ormByExercise.get(exercise.id);
        const update = ormUpdates.get(exercise.id);
        return (
          <Panel key={exercise.id} title={exercise.name}>
            {update && (
              <Choice
                legend={`Dein ORM vom ${formatDate(update.entry.date)} weicht von der Prognose ab`}
                value={update.isUsed ? "latest" : "keep"}
                options={[
                  { value: "keep", label: `Prognose: ${formatKg(update.forecastKg, 1)}` },
                  { value: "latest", label: `Eintrag: ${formatKg(update.entry.ormKg, 1)}` },
                ]}
                onChange={(value) => onToggleLatestOrm(exercise.id, value === "latest")}
              />
            )}
            {ormKg === undefined ? (
              <OrmForm exercise={exercise} user={user} accurateUpToReps={accurateUpToReps} />
            ) : (
              <VolumeEditor
                exercise={exercise}
                ormKg={ormKg}
                draft={draft}
                onChange={onChange}
              />
            )}
            <WeightStepField exercise={exercise} />
          </Panel>
        );
      })}
    </>
  );
}

interface VolumeEditorProps {
  exercise: ExerciseRecord;
  ormKg: number;
  draft: PlanDraft;
  onChange: (changes: Partial<PlanDraft>) => void;
}

function VolumeEditor({ exercise, ormKg, draft, onChange }: VolumeEditorProps) {
  const choice = draft.volumes[exercise.id] ?? AUTOMATIC_VOLUME;
  const setChoice = (changes: Partial<typeof choice>) =>
    onChange({ volumes: { ...draft.volumes, [exercise.id]: { ...choice, ...changes } } });

  const params = BASE_PARAMS.paramsSchema.safeParse(draft.params);
  const calculatedKg = params.success
    ? calculateStartVolume(
        { exercise: toEngineExercise(exercise), startOrmKg: ormKg },
        params.data,
      )
    : null;

  return (
    <>
      <p className="text-muted">
        ORM {formatKg(ormKg, 1)} zu Planbeginn
        {exercise.bodyweightFactor > 0 && " inklusive Körpergewicht"}
        {exercise.unilateral && ", alle Angaben pro Seite"}
      </p>
      <Choice
        legend="Startvolumen"
        value={choice.kind}
        options={VOLUME_OPTIONS}
        onChange={(kind) => setChoice({ kind })}
      />
      {choice.kind === "manual" && (
        <NumberField
          label="Eigenes Startvolumen"
          unit="kg"
          value={choice.manualKg}
          onChange={(manualKg) => setChoice({ manualKg })}
          hint="Sätze × Wiederholungen × Gewicht, ohne Aufwärmsätze"
        />
      )}
      {calculatedKg !== null && params.success && (
        <InfoButton
          title={`${exercise.name}: Startvolumen`}
          explanation={{
            formulaIds: ["F4", "F2", "F1"],
            steps: [
              `${formatNumber(params.data.startSets)} Sätze bei ${formatPercent(params.data.referenceIntensity)} von ${formatKg(ormKg)}, mit ${formatNumber(params.data.repsInReserve)} Wiederholungen Reserve`,
              `Ergebnis: ${formatKg(calculatedKg)}`,
            ],
          }}
        >
          <span className={choice.kind === "calculated" ? "text-lg font-semibold" : "text-muted"}>
            {choice.kind === "calculated" ? "" : "Zum Vergleich berechnet: "}
            {formatKg(calculatedKg, 0)}
          </span>
        </InfoButton>
      )}
    </>
  );
}
