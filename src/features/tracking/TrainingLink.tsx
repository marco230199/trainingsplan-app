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
}

/** Startet ein geplantes Training oder führt zum schon begonnenen. */
export function TrainingLink({ plannedSessionId, training, isPrimary = false }: TrainingLinkProps) {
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
  return (
    <Button
      variant={isPrimary ? "primary" : "secondary"}
      className={isPrimary ? "w-full" : ""}
      onClick={() =>
        void openTraining(repositories.trainings.startPlanned(plannedSessionId, today()))
      }
    >
      Training starten
    </Button>
  );
}

/** Fragt beim Start eines Trainings nach dauerhaftem Speicher, weil ab hier Daten anfallen. */
export async function openTraining(started: Promise<string>): Promise<void> {
  void requestPersistentStorage();
  navigate(`/training/${await started}`);
}
