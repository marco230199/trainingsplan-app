import { today } from "../../data/dates";
import { repositories } from "../../data/repositories";
import type { LoggedSessionRecord } from "../../data/schema";
import { requestPersistentStorage } from "../../data/storage";
import { Button } from "../../ui/Button";
import { navigate } from "../../ui/useHashRoute";

interface TrainingLinkProps {
  plannedSessionId: string;
  /** Eingetragenes Training zu diesem geplanten Training, falls vorhanden. */
  training: LoggedSessionRecord | undefined;
  isPrimary?: boolean;
  /** Freie Tage lassen sich überspringen, feste Termine verstreichen einfach. */
  skip?: "never" | "possible" | "skipped";
}

/** Startet ein geplantes Training oder führt zum schon begonnenen. */
export function TrainingLink({
  plannedSessionId,
  training,
  isPrimary = false,
  skip = "never",
}: TrainingLinkProps) {
  if (training) {
    return (
      <a
        href={`#/training/${training.id}`}
        className="inline-flex min-h-11 items-center font-semibold text-accent"
      >
        {training.finishedAt === null ? "Training fortsetzen" : "✓ Absolviert, ansehen"}
      </a>
    );
  }
  if (skip === "skipped") {
    return (
      <Button onClick={() => void repositories.plans.unskip(plannedSessionId)}>
        Doch nicht überspringen
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant={isPrimary ? "primary" : "secondary"}
        className={isPrimary ? "flex-1" : ""}
        onClick={() =>
          void openTraining(repositories.trainings.startPlanned(plannedSessionId, today()))
        }
      >
        Training starten
      </Button>
      {skip === "possible" && (
        <Button variant="quiet" onClick={() => void repositories.plans.skip(plannedSessionId)}>
          Überspringen
        </Button>
      )}
    </div>
  );
}

/** Fragt beim Start eines Trainings nach dauerhaftem Speicher, weil ab hier Daten anfallen. */
export async function openTraining(started: Promise<string>): Promise<void> {
  void requestPersistentStorage();
  navigate(`/training/${await started}`);
}
