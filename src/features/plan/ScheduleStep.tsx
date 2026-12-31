import { formatDate, today, WEEKDAYS } from "../../data/dates";
import type { ExerciseRecord, PlanDay } from "../../data/schema";
import { Button } from "../../ui/Button";
import { Choice, TextField } from "../../ui/fields";
import { Panel } from "../../ui/layout";
import type { PlanDraft } from "./buildPlan";
import { newDay } from "./wizardState";

interface ScheduleStepProps {
  draft: PlanDraft;
  exercises: ExerciseRecord[];
  /** Beim Ändern steht der Beginn fest, sonst würden sich alle Wochen verschieben. */
  isEditing: boolean;
  onChange: (changes: Partial<PlanDraft>) => void;
}

const SCHEDULE_OPTIONS = [
  { value: "fixed", label: "Feste Wochentage" },
  { value: "free", label: "Freie Tage" },
] as const;

export function ScheduleStep({ draft, exercises, isEditing, onChange }: ScheduleStepProps) {
  const updateDay = (changed: PlanDay) =>
    onChange({ days: draft.days.map((day) => (day.id === changed.id ? changed : day)) });
  const isFree = draft.schedule === "free";

  return (
    <>
      <Panel>
        <TextField
          label="Name des Plans"
          value={draft.name}
          onChange={(name) => onChange({ name })}
        />
        {isEditing ? (
          <div>
            <p className="mb-1 font-medium">Trainingstage</p>
            <p>{isFree ? "Freie Tage" : "Feste Wochentage"}</p>
          </div>
        ) : (
          <Choice
            legend="Trainingstage"
            value={draft.schedule}
            options={SCHEDULE_OPTIONS}
            onChange={(schedule) =>
              onChange({ schedule, ...(schedule === "free" ? { startDate: today() } : {}) })
            }
          />
        )}
        {isFree ? (
          <p className="text-sm text-muted">
            Du legst nur fest, was du trainierst und wie oft. Das Datum wird gespeichert, sobald du
            ein Training startest.
          </p>
        ) : isEditing ? (
          <div>
            <p className="mb-1 font-medium">Startdatum</p>
            <p className="py-2">{formatDate(draft.startDate)}</p>
          </div>
        ) : (
          <TextField
            label="Startdatum"
            type="date"
            value={draft.startDate}
            onChange={(startDate) => onChange({ startDate })}
          />
        )}
      </Panel>
      {draft.days.map((day) => (
        <DayEditor
          key={day.id}
          day={day}
          exercises={exercises}
          isFree={isFree}
          onChange={updateDay}
          onRemove={() => onChange({ days: draft.days.filter(({ id }) => id !== day.id) })}
        />
      ))}
      <Button
        className="w-full"
        onClick={() => onChange({ days: [...draft.days, newDay(draft.days, draft.startDate)] })}
      >
        Trainingstag hinzufügen
      </Button>
    </>
  );
}

interface DayEditorProps {
  day: PlanDay;
  exercises: ExerciseRecord[];
  isFree: boolean;
  onChange: (day: PlanDay) => void;
  onRemove: () => void;
}

function DayEditor({ day, exercises, isFree, onChange, onRemove }: DayEditorProps) {
  const available = exercises.filter(
    (exercise) => !exercise.archived && !day.exerciseIds.includes(exercise.id),
  );
  const setExercises = (exerciseIds: string[]) => onChange({ ...day, exerciseIds });
  const moveUp = (index: number) => {
    const reordered = [...day.exerciseIds];
    const [moved] = reordered.splice(index, 1);
    if (moved !== undefined) reordered.splice(index - 1, 0, moved);
    setExercises(reordered);
  };

  return (
    <Panel>
      <TextField
        label="Trainingstag"
        value={day.name}
        onChange={(name) => onChange({ ...day, name })}
      />
      {isFree ? (
        <FrequencyPicker
          weekdays={day.weekdays}
          onChange={(weekdays) => onChange({ ...day, weekdays })}
        />
      ) : (
        <WeekdayPicker
          selected={day.weekdays}
          onChange={(weekdays) => onChange({ ...day, weekdays })}
        />
      )}
      {day.exerciseIds.length > 0 && (
        <ol className="divide-y divide-line">
          {day.exerciseIds.map((id, index) => {
            const name = exercises.find((exercise) => exercise.id === id)?.name ?? "";
            return (
              <li key={id} className="flex min-h-12 items-center">
                <span className="flex-1 font-medium">{name}</span>
                {index > 0 && (
                  <button
                    type="button"
                    className="size-11 text-lg text-accent"
                    aria-label={`${name} nach oben`}
                    onClick={() => moveUp(index)}
                  >
                    ↑
                  </button>
                )}
                <button
                  type="button"
                  className="size-11 text-lg text-danger"
                  aria-label={`${name} entfernen`}
                  onClick={() => setExercises(day.exerciseIds.filter((other) => other !== id))}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {available.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-muted">Übung antippen, um sie hinzuzufügen</p>
          <div className="flex flex-wrap gap-2">
            {available.map((exercise) => (
              <button
                key={exercise.id}
                type="button"
                className="min-h-11 rounded-full border border-line px-4"
                onClick={() => setExercises([...day.exerciseIds, exercise.id])}
              >
                <span aria-hidden>+ </span>
                {exercise.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <Button variant="danger" onClick={onRemove}>
        Trainingstag entfernen
      </Button>
    </Panel>
  );
}

const WEEKDAY_ABBREVIATION_LENGTH = 2;

const PICKER_BUTTON_CLASS =
  "min-h-11 rounded-lg border border-line aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:text-on-accent";

interface FrequencyPickerProps {
  /** Bei freien Tagen zählt nur die Anzahl. */
  weekdays: number[];
  onChange: (weekdays: number[]) => void;
}

function FrequencyPicker({ weekdays, onChange }: FrequencyPickerProps) {
  const setCount = (count: number) => {
    const unused = WEEKDAYS.map((_, weekday) => weekday).filter((day) => !weekdays.includes(day));
    onChange([...weekdays, ...unused].slice(0, count));
  };
  return (
    <fieldset>
      <legend className="mb-1 font-medium">Wie oft pro Woche?</legend>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((label, index) => (
          <button
            key={label}
            type="button"
            aria-label={`${index + 1}-mal pro Woche`}
            aria-pressed={weekdays.length === index + 1}
            className={PICKER_BUTTON_CLASS}
            onClick={() => setCount(index + 1)}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <p className="mt-1 text-sm text-muted">
        Ein Richtwert. Trainierst du seltener, dauert der Plan länger. Trainierst du häufiger,
        steigen die Werte schneller.
      </p>
    </fieldset>
  );
}

interface WeekdayPickerProps {
  selected: number[];
  onChange: (weekdays: number[]) => void;
}

/** Mehrere Wochentage sind möglich, dann findet derselbe Trainingstag mehrmals pro Woche statt. */
function WeekdayPicker({ selected, onChange }: WeekdayPickerProps) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">Wochentage</legend>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((label, weekday) => {
          const isSelected = selected.includes(weekday);
          return (
            <button
              key={label}
              type="button"
              aria-label={label}
              aria-pressed={isSelected}
              className={PICKER_BUTTON_CLASS}
              onClick={() =>
                onChange(
                  isSelected
                    ? selected.filter((other) => other !== weekday)
                    : [...selected, weekday],
                )
              }
            >
              {label.slice(0, WEEKDAY_ABBREVIATION_LENGTH)}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-sm text-muted">
        Wähle mehrere, um diesen Tag mehrmals pro Woche zu trainieren. Gewicht, Sätze und
        Wiederholungen werden für jedes Training eigens berechnet.
      </p>
    </fieldset>
  );
}
