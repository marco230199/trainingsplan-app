import { useCallback, useMemo, useState } from "react";
import { today } from "../../data/dates";
import { mergeSessions } from "../../data/mergeSessions";
import {
  currentSessions,
  NO_TRAININGS,
  progressBefore,
  type TrainingHistory,
} from "../../data/progress";
import { currentOrms, latestBodyweight, repositories } from "../../data/repositories";
import type {
  CustomModeRecord,
  ExerciseRecord,
  OrmEntryRecord,
  PlannedSessionRecord,
  PlanRecord,
  SettingsRecord,
  UserRecord,
} from "../../data/schema";
import { useLive } from "../../data/useLive";
import { PlanNotComputableError } from "../../engine/formulas/f7SetsAndReps";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { modeOfBlock } from "../../engine/modes/blockMode";
import { blocksOf } from "../../engine/plan/course";
import { Button } from "../../ui/Button";
import { Loading, Notice, PageTitle } from "../../ui/layout";
import { navigate } from "../../ui/useHashRoute";
import { ParamFields } from "../settings/ParamFields";
import {
  buildPlan,
  findProblems,
  type BuiltPlan,
  type PlanContext,
  type PlanDraft,
} from "./buildPlan";
import { CourseStep } from "./CourseStep";
import { ExercisesStep } from "./ExercisesStep";
import { ormsForEditing } from "./ormsForEditing";
import { PlanWeeks, type SessionView } from "./PlanWeeks";
import { ScheduleStep } from "./ScheduleStep";
import {
  createWizardState,
  editWizardState,
  newSeed,
  type WizardState,
  type WizardStep,
} from "./wizardState";

const STEPS: readonly { id: WizardStep; label: string }[] = [
  { id: "schedule", label: "Tage" },
  { id: "course", label: "Verlauf" },
  { id: "exercises", label: "Volumen" },
  { id: "params", label: "Parameter" },
  { id: "preview", label: "Vorschau" },
];

interface PlanWizardProps {
  /** null = neuer Plan, sonst wird dieser Plan geändert. */
  planId: string | null;
  state: WizardState | null;
  onChange: (state: WizardState | null) => void;
}

/** Der gespeicherte Plan, der geändert wird. */
interface EditedPlan {
  plan: PlanRecord;
  sessions: PlannedSessionRecord[];
}

const loadNothing = () => Promise.resolve(null);

export function PlanWizard({ planId, state, onChange }: PlanWizardProps) {
  const user = useLive(repositories.users.current);
  const settings = useLive(repositories.settings.current);
  const exercises = useLive(repositories.exercises.list);
  const orms = useLive(repositories.orms.list);
  const trainings = useLive(repositories.trainings.list);
  const sets = useLive(repositories.trainings.allSets);
  const customModes = useLive(repositories.customModes.list);
  const loadEdited = useCallback(async (): Promise<EditedPlan | null> => {
    if (planId === null) return null;
    const plan = await repositories.plans.get(planId);
    return plan && { plan, sessions: await repositories.plans.sessions(planId) };
  }, [planId]);
  const edited = useLive<EditedPlan | null>(planId === null ? loadNothing : loadEdited);
  if (
    !user ||
    !settings ||
    !exercises ||
    !orms ||
    !trainings ||
    !sets ||
    !customModes ||
    edited === undefined
  ) {
    return <Loading />;
  }
  if (planId !== null && edited === null) {
    return <PageTitle back={PLANS_LINK}>Diesen Plan gibt es nicht</PageTitle>;
  }

  if (!state) {
    return (
      <>
        <PageTitle back={backLink(edited)}>{wizardTitle(edited)}</PageTitle>
        <p className="mb-4">
          {edited
            ? "Neu berechnet werden nur Trainings ab heute, die du noch nicht begonnen hast. Alle anderen bleiben unverändert."
            : "Du legst Tage, Übungen und den Verlauf fest. Die App berechnet daraus Gewicht, Sätze und Wiederholungen für jede Woche."}
        </p>
        <Button
          variant="primary"
          onClick={() =>
            onChange(
              edited
                ? editWizardState(edited.plan)
                : createWizardState(settings),
            )
          }
        >
          {edited ? "Änderung beginnen" : "Plan beginnen"}
        </Button>
      </>
    );
  }
  return (
    <WizardSteps
      state={state}
      onChange={onChange}
      edited={edited}
      user={user}
      settings={settings}
      exercises={exercises}
      orms={orms}
      trainings={trainings}
      sets={sets}
      customModes={customModes}
    />
  );
}

const PLANS_LINK = { href: "#/plaene", label: "Pläne" };

function backLink(edited: EditedPlan | null) {
  return edited ? { href: `#/plaene/${edited.plan.id}`, label: edited.plan.name } : PLANS_LINK;
}

function wizardTitle(edited: EditedPlan | null): string {
  return edited ? "Plan ändern" : "Neuer Plan";
}

interface WizardStepsProps {
  state: WizardState;
  onChange: (state: WizardState | null) => void;
  edited: EditedPlan | null;
  user: UserRecord;
  settings: SettingsRecord;
  exercises: ExerciseRecord[];
  orms: OrmEntryRecord[];
  trainings: TrainingHistory["trainings"];
  sets: TrainingHistory["sets"];
  customModes: CustomModeRecord[];
}

function WizardSteps({
  state,
  onChange,
  edited,
  user,
  settings,
  exercises,
  orms,
  trainings,
  sets,
  customModes,
}: WizardStepsProps) {
  const { draft, step, useLatestOrm } = state;
  const [isSaving, setIsSaving] = useState(false);
  const { startOrms, updates } = useMemo(() => {
    const latest = currentOrms(orms);
    if (edited) {
      const { plan, sessions } = edited;
      const weekOf =
        draft.progression === "training"
          ? (exerciseId: string, date: string) =>
              progressBefore(plan, sessions, { trainings, sets }, exerciseId, date)
          : undefined;
      return ormsForEditing(plan, exercises, latest, draft.params, useLatestOrm, weekOf);
    }
    const startOrms = new Map([...latest].map(([id, entry]) => [id, entry.ormKg]));
    return { startOrms, updates: new Map() };
  }, [
    edited,
    exercises,
    orms,
    draft.params,
    draft.progression,
    useLatestOrm,
    trainings,
    sets,
  ]);

  const context = useMemo<PlanContext>(
    () => ({
      exercises,
      ormByExercise: startOrms,
      bodyweightKg: latestBodyweight(user),
    }),
    [exercises, startOrms, user],
  );

  const problems = findProblems(draft, context);
  const allProblems = Object.values(problems).flat();
  const stepProblems = step === "preview" ? allProblems : problems[step];
  const preview = useMemo(
    () => (step === "preview" ? tryBuild(draft, context) : null),
    [step, draft, context],
  );

  const previewWeeks = useMemo(
    () => (preview?.built ? toPreview(preview.built, edited, { trainings, sets }) : null),
    [preview, edited, trainings, sets],
  );

  const input = preview?.built?.revision.input;
  const usesRandomness =
    input?.exercises.some((entry) =>
      blocksOf(entry, input).some((block) => modeOfBlock(block).usesRandomness),
    ) ?? false;

  const stepIndex = STEPS.findIndex(({ id }) => id === step);
  const previousStep = STEPS[stepIndex - 1];
  const nextStep = STEPS[stepIndex + 1];

  const changeDraft = (changes: Partial<PlanDraft>) =>
    onChange({ ...state, draft: { ...draft, ...changes } });
  const goTo = (target: WizardStep) => {
    onChange({ ...state, step: target });
    window.scrollTo(0, 0);
  };

  async function save({ plan, revision, sessions }: BuiltPlan) {
    setIsSaving(true);
    let id = edited?.plan.id;
    if (id === undefined) id = await repositories.plans.create(plan, sessions);
    else await repositories.plans.revise(id, plan, revision, sessions);
    onChange(null);
    navigate(`/plaene/${id}`);
  }

  return (
    <>
      <PageTitle back={backLink(edited)}>{wizardTitle(edited)}</PageTitle>
      <nav aria-label="Schritte" className="mb-5">
        <ol className="grid grid-cols-5 gap-1">
          {STEPS.map(({ id, label }, index) => (
            <li key={id}>
              <button
                type="button"
                aria-current={id === step ? "step" : undefined}
                onClick={() => goTo(id)}
                className={`min-h-11 w-full border-t-4 pt-1 text-left text-xs ${
                  index <= stepIndex ? "border-accent" : "border-line text-muted"
                } ${id === step ? "font-bold" : ""}`}
              >
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {step === "schedule" && (
        <ScheduleStep
          draft={draft}
          exercises={exercises}
          isEditing={edited !== null}
          onChange={changeDraft}
        />
      )}
      {step === "course" && (
        <CourseStep
          draft={draft}
          exercises={exercises}
          settings={settings}
          customModes={customModes}
          isEditing={edited !== null}
          onChange={changeDraft}
        />
      )}
      {step === "exercises" && (
        <ExercisesStep
          draft={draft}
          context={context}
          user={user}
          accurateUpToReps={settings.estimateAccurateUpToReps}
          ormUpdates={updates}
          onToggleLatestOrm={(exerciseId, useLatest) =>
            onChange({
              ...state,
              useLatestOrm: useLatest
                ? [...useLatestOrm, exerciseId]
                : useLatestOrm.filter((id) => id !== exerciseId),
            })
          }
          onChange={changeDraft}
        />
      )}
      {step === "params" && (
        <div className="space-y-5">
          <p>
            Diese Werte gelten für den ganzen Plan, egal in welchem Abschnitt. Deine Vorgaben für neue Pläne änderst du in den
            Einstellungen.
          </p>
          <ParamFields
            set={BASE_PARAMS}
            params={draft.params}
            onChange={(key, value) => changeDraft({ params: { ...draft.params, [key]: value } })}
          />
        </div>
      )}
      {previewWeeks && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex-1 text-sm text-muted">
              {edited
                ? "Begonnene und absolvierte Trainings sind hier unverändert enthalten."
                : usesRandomness
                  ? "Intensitäten zufällig ausgelost"
                  : "Gewicht, Sätze und Wiederholungen für jede Woche"}
            </p>
            {usesRandomness && (
              <Button onClick={() => changeDraft({ seed: newSeed() })}>Neu auslosen</Button>
            )}
          </div>
          <PlanWeeks {...previewWeeks} exercises={exercises} />
        </>
      )}

      <div className="mt-5 space-y-4">
        <Notice messages={preview?.error ? [preview.error] : stepProblems} />
        <div className="flex gap-3">
          {previousStep && (
            <Button className="flex-1" onClick={() => goTo(previousStep.id)}>
              Zurück
            </Button>
          )}
          {nextStep && (
            <Button
              variant="primary"
              className="flex-1"
              disabled={stepProblems.length > 0}
              onClick={() => goTo(nextStep.id)}
            >
              Weiter
            </Button>
          )}
          {preview?.built && (
            <Button
              variant="primary"
              className="flex-1"
              disabled={isSaving}
              onClick={() => preview.built && void save(preview.built)}
            >
              {edited ? "Änderung speichern" : "Plan speichern"}
            </Button>
          )}
        </div>
        <Button
          variant="quiet"
          onClick={() => {
            if (window.confirm("Eingaben für diesen Plan verwerfen?")) onChange(null);
          }}
        >
          Eingaben verwerfen
        </Button>
      </div>
    </>
  );
}

/** Die Vorschau zeigt genau das, was nach dem Speichern im Plan steht. */
function toPreview(built: BuiltPlan, edited: EditedPlan | null, history: TrainingHistory) {
  if (!edited) {
    const sessions = built.sessions.map((session): SessionView => ({ ...session, revision: 0 }));
    return {
      plan: built.plan,
      sessions: currentSessions(built.plan, sessions, NO_TRAININGS, today()),
    };
  }
  const startedIds = new Set(
    history.trainings.flatMap((training) => training.plannedSessionId ?? []),
  );
  const { kept, added } = mergeSessions(edited.sessions, startedIds, built.sessions, today());
  const { revisions } = edited.plan;
  const plan = { ...built.plan, revisions: [...revisions, built.revision] };
  const sessions: SessionView[] = [
    ...kept,
    ...added.map((session) => ({ ...session, revision: revisions.length })),
  ];
  return { plan, sessions: currentSessions(plan, sessions, history, today()) };
}

/** Berechnet die Vorschau. Unberechenbare Eingaben ergeben eine Meldung statt eines Absturzes. */
function tryBuild(draft: PlanDraft, context: PlanContext): { built?: BuiltPlan; error?: string } {
  const problems = findProblems(draft, context);
  if (Object.values(problems).some((messages: string[]) => messages.length > 0)) return {};
  try {
    return { built: buildPlan(draft, context) };
  } catch (error) {
    if (error instanceof PlanNotComputableError) return { error: error.message };
    throw error;
  }
}
