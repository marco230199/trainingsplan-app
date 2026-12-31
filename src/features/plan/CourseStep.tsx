import { addDays, DAYS_PER_WEEK, formatDate, isIsoDate, today } from "../../data/dates";
import type { CustomModeRecord, ExerciseRecord, SettingsRecord } from "../../data/schema";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { Choice } from "../../ui/fields";
import { Notice, Panel } from "../../ui/layout";
import { copyBlocks, toPlanBlocks, weeksOf, type BlockDraft } from "./blockDraft";
import { BlocksEditor } from "./BlocksEditor";
import { usedExercises, type PlanDraft } from "./buildPlan";
import { targetMessages } from "./courseText";
import { CourseView } from "./CourseView";
import { DayShiftsPanel } from "./DayShiftsPanel";

interface CourseStepProps {
  draft: PlanDraft;
  exercises: ExerciseRecord[];
  settings: SettingsRecord;
  customModes: CustomModeRecord[];
  isEditing: boolean;
  onChange: (changes: Partial<PlanDraft>) => void;
}

/** Verlauf des ganzen Plans und Ausnahmen für einzelne Übungen. */
export function CourseStep({
  draft,
  exercises,
  settings,
  customModes,
  isEditing,
  onChange,
}: CourseStepProps) {
  const parsed = BASE_PARAMS.paramsSchema.safeParse(draft.params);
  const thresholds = parsed.success ? parsed.data : null;
  const planBlocks = toPlanBlocks(draft.blocks);
  const isFree = draft.schedule === "free";
  const used = usedExercises(draft, exercises);
  /** undefined bei älteren Plänen, deren Werte sich nur wochenweise ändern. */
  const frequencyOf = (exerciseId: string) =>
    draft.progression === "training"
      ? draft.days
          .filter((day) => day.exerciseIds.includes(exerciseId))
          .reduce((sum, day) => sum + day.weekdays.length, 0) || 1
      : undefined;
  const followers = used.filter(({ id }) => !draft.exerciseBlocks[id]);
  const planFrequency =
    draft.progression === "training"
      ? Math.max(1, ...followers.map(({ id }) => frequencyOf(id) ?? 1))
      : undefined;
  const trainingsPerWeek = draft.days.reduce((sum, day) => sum + day.weekdays.length, 0);

  const setOwnBlocks = (exerciseId: string, blocks: BlockDraft[] | null) => {
    const others = Object.entries(draft.exerciseBlocks).filter(([id]) => id !== exerciseId);
    onChange({
      exerciseBlocks: Object.fromEntries(blocks ? [...others, [exerciseId, blocks]] : others),
    });
  };

  return (
    <>
      <p className="mb-4">
        Der Modus bestimmt, wie sich Intensität und Volumen über die Wochen ändern. Mit weiteren
        Abschnitten kombinierst du mehrere Modi in einem Plan.
      </p>
      <BlocksEditor
        blocks={draft.blocks}
        settings={settings}
        customModes={customModes}
        isFree={isFree}
        onChange={(blocks) => onChange({ blocks })}
      />
      {planBlocks && (
        <Panel title="So verläuft dein Plan">
          <p>
            {isFree
              ? `${weekCount(weeksOf(draft.blocks))} mit zusammen ${weeksOf(draft.blocks) * trainingsPerWeek} Trainings, ohne feste Termine`
              : describeLength(draft.startDate, weeksOf(draft.blocks))}
          </p>
          {isFree && !isEditing && trainingsPerWeek > 0 && (
            <Notice
              messages={targetMessages(
                planBlocks,
                Array.from(
                  { length: weeksOf(draft.blocks) * trainingsPerWeek },
                  (_, index) => Math.floor(index / trainingsPerWeek),
                ),
                trainingsPerWeek,
                today(),
              )}
            />
          )}
          <CourseView blocks={planBlocks} thresholds={thresholds} perWeek={planFrequency} />
        </Panel>
      )}

      <DayShiftsPanel
        days={draft.days}
        startDate={draft.startDate}
        isFree={isFree}
        shifts={draft.dayShifts}
        onChange={(dayShifts) => onChange({ dayShifts })}
      />

      <h2 className="mb-2 text-lg font-semibold">Einzelne Übungen</h2>
      <p className="mb-4">
        Normalerweise folgen alle Übungen dem Plan. Mit „Eigener“ gibst du einer Übung andere
        Abschnitte. Sie müssen zusammen so lange dauern wie der Plan.
      </p>
      {used.map((exercise) => (
        <OwnCourse
          key={exercise.id}
          name={exercise.name}
          planBlocks={draft.blocks}
          ownBlocks={draft.exerciseBlocks[exercise.id] ?? null}
          settings={settings}
          customModes={customModes}
          thresholds={thresholds}
          isFree={isFree}
          perWeek={frequencyOf(exercise.id)}
          onChange={(blocks) => setOwnBlocks(exercise.id, blocks)}
        />
      ))}
    </>
  );
}

function describeLength(startDate: string, weeks: number): string {
  if (!isIsoDate(startDate)) return weekCount(weeks);
  return `${weekCount(weeks)}, bis ${formatDate(addDays(startDate, weeks * DAYS_PER_WEEK - 1))}`;
}

function weekCount(weeks: number): string {
  return `${weeks} ${weeks === 1 ? "Woche" : "Wochen"}`;
}

const COURSE_OPTIONS = [
  { value: "plan", label: "Wie der Plan" },
  { value: "own", label: "Eigener" },
] as const;

interface OwnCourseProps {
  name: string;
  planBlocks: BlockDraft[];
  /** null = die Übung folgt dem Plan. */
  ownBlocks: BlockDraft[] | null;
  settings: SettingsRecord;
  customModes: CustomModeRecord[];
  thresholds: Parameters<typeof CourseView>[0]["thresholds"];
  isFree: boolean;
  perWeek: number | undefined;
  onChange: (blocks: BlockDraft[] | null) => void;
}

function OwnCourse({
  name,
  planBlocks,
  ownBlocks,
  settings,
  customModes,
  thresholds,
  isFree,
  perWeek,
  onChange,
}: OwnCourseProps) {
  const checkedBlocks = ownBlocks && toPlanBlocks(ownBlocks);
  const planWeeks = weeksOf(planBlocks);
  const ownWeeks = ownBlocks ? weeksOf(ownBlocks) : planWeeks;
  return (
    <>
      <Panel>
        <Choice
          legend={`Verlauf für ${name}`}
          value={ownBlocks ? "own" : "plan"}
          options={COURSE_OPTIONS}
          onChange={(value) => onChange(value === "own" ? copyBlocks(planBlocks) : null)}
        />
      </Panel>
      {ownBlocks && (
        <div className="mb-5 border-l-4 border-accent pl-3">
          <BlocksEditor
            blocks={ownBlocks}
            settings={settings}
            customModes={customModes}
            titlePrefix={name}
            isFree={isFree}
            onChange={onChange}
          />
          {checkedBlocks && (
            <Panel title={`So verläuft ${name}`}>
              <p className={ownWeeks === planWeeks ? "" : "text-danger"}>
                {weekCount(ownWeeks)}, der Plan dauert {weekCount(planWeeks)}
              </p>
              <CourseView blocks={checkedBlocks} thresholds={thresholds} perWeek={perWeek} />
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
