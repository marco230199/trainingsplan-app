import { formatDate } from "../../data/dates";
import { isFreePlan } from "../../data/progress";
import { repositories } from "../../data/repositories";
import { latestRevision, type PlanRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { Loading, PageTitle } from "../../ui/layout";

export function PlansPage({ hasDraft }: { hasDraft: boolean }) {
  const plans = useLive(repositories.plans.list);
  if (!plans) return <Loading />;
  return (
    <>
      <PageTitle>Pläne</PageTitle>
      {plans.length === 0 ? (
        <p className="mb-5">
          Du hast noch keinen Plan. Lege fest, was du wie oft trainierst.
        </p>
      ) : (
        <ul className="mb-5 divide-y divide-line rounded-xl border border-line bg-surface">
          {plans.map((plan) => (
            <li key={plan.id}>
              <a href={`#/plaene/${plan.id}`} className="block px-4 py-3">
                <span className="font-semibold">{plan.name}</span>
                <span className="block text-sm text-muted">
                  {isFreePlan(plan) ? "Freie Tage" : `ab ${formatDate(plan.startDate)}`}, {plan.weeks}{" "}
                  {plan.weeks === 1 ? "Woche" : "Wochen"}, {describeFrequency(plan)}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a
        href="#/plaene/neu"
        className="flex min-h-11 items-center justify-center rounded-lg bg-accent font-semibold text-on-accent"
      >
        {hasDraft ? "Angefangenen Plan fortsetzen" : "Plan erstellen"}
      </a>
    </>
  );
}

function describeFrequency(plan: PlanRecord): string {
  const count = latestRevision(plan).days.reduce((sum, day) => sum + day.weekdays.length, 0);
  return `${count} ${count === 1 ? "Training" : "Trainings"} pro Woche`;
}
