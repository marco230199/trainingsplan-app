import { lazy, Suspense, useState } from "react";
import { repositories } from "./data/repositories";
import { useLive } from "./data/useLive";
import { MorePage } from "./features/more/MorePage";
import { ExercisePage, NewExercisePage } from "./features/exercises/ExercisePage";
import { ExercisesPage } from "./features/exercises/ExercisesPage";
import { CustomModePage } from "./features/modes/CustomModePage";
import { CustomModesPage } from "./features/modes/CustomModesPage";
import { PlanPage } from "./features/plan/PlanPage";
import { PlansPage } from "./features/plan/PlansPage";
import { PlanWizard } from "./features/plan/PlanWizard";
import type { WizardState } from "./features/plan/wizardState";
import { SettingsPage } from "./features/settings/SettingsPage";
import { SourcesPage } from "./features/sources/SourcesPage";
import { TrainingPage } from "./features/tracking/TrainingPage";
import { TrainingsPage } from "./features/tracking/TrainingsPage";
import { Dialog } from "./ui/Dialog";
import { Loading } from "./ui/layout";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { useHashRoute } from "./ui/useHashRoute";

// Die Diagramm-Bibliothek ist groß und wird erst mit der Auswertung geladen.
const AnalyticsPage = lazy(() => import("./features/analytics/AnalyticsPage"));

const NAVIGATION = [
  { page: "training", label: "Training", includes: [] },
  { page: "auswertung", label: "Auswertung", includes: [] },
  { page: "plaene", label: "Pläne", includes: [] },
  { page: "uebungen", label: "Übungen", includes: [] },
  { page: "mehr", label: "Mehr", includes: ["modi", "formeln", "einstellungen"] },
] as const satisfies { page: string; label: string; includes: string[] }[];

const NEW_PLAN = "neu";

export function App() {
  const [page = "training", detail, action] = useHashRoute();
  // Angefangene Pläne bleiben beim Seitenwechsel erhalten, nicht beim Neuladen.
  // Schlüssel ist die ID des geänderten Plans oder NEW_PLAN.
  const [wizards, setWizards] = useState<Record<string, WizardState | null>>({});
  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-20">
      <ErrorBoundary key={`${page}/${detail ?? ""}/${action ?? ""}`}>
        <main className="px-4 pt-5">
          <Page
            page={page}
            detail={detail}
            action={action}
            wizards={wizards}
            onWizardChange={(key, state) => setWizards((current) => ({ ...current, [key]: state }))}
          />
        </main>
        <Disclaimer />
      </ErrorBoundary>
      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto flex max-w-2xl justify-between">
          {NAVIGATION.map((item) => (
            <li key={item.page} className="grow">
              <a
                href={`#/${item.page}`}
                aria-current={isActive(item, page) ? "page" : undefined}
                className="flex min-h-14 items-center justify-center border-t-2 border-transparent px-1 text-[0.8125rem] text-muted aria-[current=page]:border-accent aria-[current=page]:font-bold aria-[current=page]:text-accent"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function isActive(item: { page: string; includes: readonly string[] }, page: string): boolean {
  return item.page === page || item.includes.includes(page);
}

interface PageProps {
  page: string;
  detail: string | undefined;
  action: string | undefined;
  wizards: Record<string, WizardState | null>;
  onWizardChange: (key: string, state: WizardState | null) => void;
}

function Page({ page, detail, action, wizards, onWizardChange }: PageProps) {
  const wizardFor = (planId: string | null) => {
    const key = planId ?? NEW_PLAN;
    return (
      <PlanWizard
        planId={planId}
        state={wizards[key] ?? null}
        onChange={(state) => onWizardChange(key, state)}
      />
    );
  };
  switch (page) {
    case "uebungen":
      if (detail === "neu") return <NewExercisePage />;
      return detail ? <ExercisePage exerciseId={detail} /> : <ExercisesPage />;
    case "auswertung":
      return (
        <Suspense fallback={<Loading />}>
          <AnalyticsPage />
        </Suspense>
      );
    case "mehr":
      return <MorePage />;
    case "modi":
      if (!detail) return <CustomModesPage />;
      return <CustomModePage modeId={detail === "neu" ? null : detail} />;
    case "formeln":
      return <SourcesPage />;
    case "einstellungen":
      return <SettingsPage />;
    case "plaene":
      if (detail === NEW_PLAN) return wizardFor(null);
      if (detail && action === "aendern") return wizardFor(detail);
      return detail ? (
        <PlanPage planId={detail} />
      ) : (
        <PlansPage hasDraft={Boolean(wizards[NEW_PLAN])} />
      );
    default:
      return detail ? <TrainingPage trainingId={detail} /> : <TrainingsPage />;
  }
}

/** Erscheint einmalig beim ersten Start. */
function Disclaimer() {
  const settings = useLive(repositories.settings.current);
  if (!settings || settings.disclaimerSeen) return null;
  return (
    <Dialog
      title="Bevor du loslegst"
      closeLabel="Verstanden"
      onClose={() => void repositories.settings.update({ disclaimerSeen: true })}
    >
      <p>
        Diese App ersetzt keine medizinische Beratung. Die Pläne beruhen auf Durchschnittswerten und
        Annahmen. Bei Schmerzen oder Vorerkrankungen sprich vorher mit einer Ärztin oder einem Arzt.
      </p>
    </Dialog>
  );
}
