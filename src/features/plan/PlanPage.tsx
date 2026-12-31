import { useCallback, useState } from "react";
import { formatDate, planWeekOf, today } from "../../data/dates";
import { isFreePlan } from "../../data/progress";
import { repositories } from "../../data/repositories";
import { latestRevision } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { formatNumber } from "../../engine/format";
import { getPlanMode } from "../../engine/modes";
import { modeOfBlock } from "../../engine/modes/blockMode";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { timesPerWeek } from "../../engine/plan/course";
import type { NumericParams, ParamField, PlanBlock } from "../../engine/types";
import { Button } from "../../ui/Button";
import { Loading, Notice, PageTitle } from "../../ui/layout";
import { navigate } from "../../ui/useHashRoute";
import { TrainingLink } from "../tracking/TrainingLink";
import { exampleFrequency, targetMessages } from "./courseText";
import { CourseView } from "./CourseView";
import { PlanWeeks } from "./PlanWeeks";

const BACK = { href: "#/plaene", label: "Pläne" };
const PERCENT = 100;

export function PlanPage({ planId }: { planId: string }) {
  const plan = useLive(useCallback(() => repositories.plans.get(planId), [planId]));
  const sessions = useLive(useCallback(() => repositories.plans.sessions(planId), [planId]));
  const exercises = useLive(repositories.exercises.list);
  const trainings = useLive(repositories.trainings.list);
  if (plan === undefined || !sessions || !exercises || !trainings) return <Loading />;
  if (plan === null) return <PageTitle back={BACK}>Diesen Plan gibt es nicht</PageTitle>;

  const revision = latestRevision(plan);
  const { input } = revision;
  const isFree = isFreePlan(plan);
  const startedIds = new Set(trainings.map((training) => training.plannedSessionId));
  const open = sessions.filter((session) => !startedIds.has(session.id) && !session.skipped);
  const currentWeek = isFree
    ? (open[0]?.week ?? plan.weeks - 1)
    : Math.min(planWeekOf(plan.startDate, today()), plan.weeks - 1);
  const isPerTraining = input.progression === "training";
  const details = [
    ...describeParams(BASE_PARAMS.paramFields, revision.params),
    { label: "Seed der Auslosung", value: revision.seed },
    { label: "Version des Rechenkerns", value: revision.engineVersion },
    { label: "Fassung des Plans", value: String(plan.revisions.length) },
  ];

  return (
    <>
      <PageTitle back={BACK}>{plan.name}</PageTitle>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-muted">
          {isFree ? "Freie Tage" : `Ab ${formatDate(plan.startDate)}`}, {plan.weeks} {plan.weeks === 1 ? "Woche" : "Wochen"}
        </p>
        <a
          href={`#/plaene/${plan.id}/aendern`}
          className="flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 font-medium"
        >
          Plan ändern
        </a>
      </div>
      {isFree && (
        <div className="mb-4">
          <Notice
            messages={targetMessages(
              input.blocks,
              open.map((session) => session.week),
              input.days.length,
              today(),
            )}
          />
        </div>
      )}
      <CoursePanel
        title="Verlauf"
        blocks={input.blocks}
        params={revision.params}
        perWeek={isPerTraining ? exampleFrequency(input) : undefined}
      />
      {input.exercises.map(
        ({ exercise, blocks }) =>
          blocks && (
            <CoursePanel
              key={exercise.id}
              title={`Eigener Verlauf: ${exercises.find(({ id }) => id === exercise.id)?.name ?? ""}`}
              blocks={blocks}
              params={revision.params}
              perWeek={isPerTraining ? timesPerWeek(input, exercise.id) : undefined}
            />
          ),
      )}
      <PlanWeeks
        plan={plan}
        sessions={sessions}
        exercises={exercises}
        openWeek={currentWeek}
        renderStatus={(session) =>
          session.id !== undefined && (
            <TrainingLink
              plannedSessionId={session.id}
              training={trainings.find((training) => training.plannedSessionId === session.id)}
              skip={isFree ? (session.skipped ? "skipped" : "possible") : "never"}
            />
          )
        }
      />
      <details className="mb-5 rounded-xl border border-line bg-surface px-4">
        <summary className="flex min-h-14 cursor-pointer items-center font-semibold">
          Parameter dieses Plans
        </summary>
        <DetailList details={details} />
      </details>
      <Button
        variant="danger"
        onClick={() => {
          const question = `Plan „${plan.name}“ endgültig löschen? Eingetragene Trainings bleiben erhalten.`;
          if (!window.confirm(question)) return;
          void repositories.plans.remove(plan.id).then(() => navigate("/plaene"));
        }}
      >
        Plan löschen
      </Button>
    </>
  );
}

interface Detail {
  label: string;
  value: string;
}

function describeParams(fields: readonly ParamField[], params: NumericParams): Detail[] {
  return fields.map((field) => {
    const value = params[field.key] ?? 0;
    return {
      label: field.label,
      value: `${formatNumber(field.isPercent ? value * PERCENT : value)} ${field.unit}`,
    };
  });
}

function DetailList({ details }: { details: Detail[] }) {
  return (
    <dl className="pb-4 text-sm">
      {details.map(({ label, value }) => (
        <div key={label} className="flex justify-between gap-4 border-t border-line py-2">
          <dt>{label}</dt>
          <dd className="text-right wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface CoursePanelProps {
  title: string;
  blocks: PlanBlock[];
  params: NumericParams;
  perWeek: number | undefined;
}

/** Verlauf der aktuellen Fassung: Diagramm und Werte jedes Abschnitts. */
function CoursePanel({ title, blocks, params, perWeek }: CoursePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const names = blocks.map((block) => `${modeOfBlock(block).name} (${block.weeks} Wo.)`);
  return (
    <details
      className="mb-5 rounded-xl border border-line bg-surface px-4"
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-14 cursor-pointer flex-col justify-center py-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{names.join(", ")}</span>
      </summary>
      {/* Das Diagramm braucht eine sichtbare Breite und entsteht deshalb erst beim Aufklappen. */}
      {isOpen && (
        <div className="space-y-4 pb-4">
          <CourseView
            blocks={blocks}
            thresholds={BASE_PARAMS.paramsSchema.parse(params)}
            perWeek={perWeek}
          />
          {/* Bei eigenen Modi stehen alle Werte schon in der Tabelle unter dem Diagramm. */}
          {blocks.map((block, index) => !block.custom && (
            <section key={index}>
              <h3 className="mb-1 font-medium">{names[index]}</h3>
              {block.targetDate !== undefined && (
                <p className="text-sm">Zieldatum: {formatDate(block.targetDate)}</p>
              )}
              <DetailList
                details={describeParams(getPlanMode(block.modeId).paramFields, block.params)}
              />
            </section>
          ))}
        </div>
      )}
    </details>
  );
}
