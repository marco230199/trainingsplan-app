import { addDays, DAYS_PER_WEEK, formatDate, isIsoDate } from "../../data/dates";
import type { CustomModeRecord, ExerciseRecord, SettingsRecord } from "../../data/schema";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { Choice } from "../../ui/fields";
import { Panel } from "../../ui/layout";
import { copyBlocks, toPlanBlocks, weeksOf, type BlockDraft } from "./blockDraft";
import { BlocksEditor } from "./BlocksEditor";
import { usedExercises, type PlanDraft } from "./buildPlan";
import { CourseView } from "./CourseView";
import { DayShiftsPanel } from "./DayShiftsPanel";

interface CourseStepProps {
  draft: PlanDraft;
  exercises: ExerciseRecord[];
  settings: SettingsRecord;
  customModes: CustomModeRecord[];
  onChange: (changes: Partial<PlanDraft>) => void;
}

/** Verlauf des ganzen Plans und Ausnahmen für einzelne Übungen. */
export function CourseStep({
  draft,
  exercises,
  settings,
  customModes,
  onChange,
}: CourseStepProps) {
  const parsed = BASE_PARAMS.paramsSchema.safeParse(draft.params);
  const thresholds = parsed.success ? parsed.data : null;
  const planBlocks = toPlanBlocks(draft.blocks);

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
        onChange={(blocks) => onChange({ blocks })}
      />
      {planBlocks && (
        <Panel title="So verläuft dein Plan">
          <p>{describeLength(draft.startDate, weeksOf(draft.blocks))}</p>
          <CourseView blocks={planBlocks} thresholds={thresholds} />
        </Panel>
      )}

      <DayShiftsPanel
        days={draft.days}
        startDate={draft.startDate}
        shifts={draft.dayShifts}
        onChange={(dayShifts) => onChange({ dayShifts })}
      />

      <h2 className="mb-2 text-lg font-semibold">Einzelne Übungen</h2>
      <p className="mb-4">
        Normalerweise folgen alle Übungen dem Plan. Mit „Eigener“ gibst du einer Übung andere
        Abschnitte. Sie müssen zusammen so lange dauern wie der Plan.
      </p>
      {usedExercises(draft, exercises).map((exercise) => (
        <OwnCourse
          key={exercise.id}
          name={exercise.name}
          planBlocks={draft.blocks}
          ownBlocks={draft.exerciseBlocks[exercise.id] ?? null}
          settings={settings}
          customModes={customModes}
          thresholds={thresholds}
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
  onChange: (blocks: BlockDraft[] | null) => void;
}

function OwnCourse({
  name,
  planBlocks,
  ownBlocks,
  settings,
  customModes,
  thresholds,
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
            onChange={onChange}
          />
          {checkedBlocks && (
            <Panel title={`So verläuft ${name}`}>
              <p className={ownWeeks === planWeeks ? "" : "text-danger"}>
                {weekCount(ownWeeks)}, der Plan dauert {weekCount(planWeeks)}
              </p>
              <CourseView blocks={checkedBlocks} thresholds={thresholds} />
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
