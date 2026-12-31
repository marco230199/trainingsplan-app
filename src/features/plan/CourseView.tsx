import { lazy, Suspense } from "react";
import { largeRises, planCourse, type RiseThresholds } from "../../engine/plan/course";
import type { PlanBlock } from "../../engine/types";
import { Loading, Notice } from "../../ui/layout";
import { InfoButton } from "../sources/InfoButton";
import { describeSteps } from "./courseText";
import { riseText } from "./hintText";

/** Die Diagrammbibliothek ist groß und wird deshalb erst bei Bedarf geladen. */
const CourseChart = lazy(() => import("./CourseChart"));

interface CourseViewProps {
  blocks: PlanBlock[];
  /** null, solange die Schwellen in den Planwerten ungültig sind. */
  thresholds: RiseThresholds | null;
  /** Trainings einer Übung pro Woche. Fehlt bei Plänen, die sich nur wochenweise ändern. */
  perWeek?: number | undefined;
}

/** Diagramm des Verlaufs mit Hinweisen auf große Anstiege. */
export function CourseView({ blocks, thresholds, perWeek }: CourseViewProps) {
  // Die Hinweise vergleichen immer ganze Wochen.
  const rises = thresholds ? largeRises(planCourse(blocks), thresholds) : [];
  return (
    <>
      <Suspense fallback={<Loading />}>
        <CourseChart course={planCourse(blocks, perWeek)} perWeek={perWeek} />
      </Suspense>
      {perWeek !== undefined && (
        <div className="flex items-start gap-1">
          <div className="flex-1 space-y-2 text-sm">
            <p className="text-muted">
              Bei {perWeek} {perWeek === 1 ? "Training" : "Trainings"} derselben Übung pro Woche:
            </p>
            {blocks.map((block, index) => (
              <p key={index}>
                {blocks.length > 1 && `Abschnitt ${index + 1}: `}
                {describeSteps(block, perWeek)}
              </p>
            ))}
          </div>
          <InfoButton
            title="Steigerung von Training zu Training"
            explanation={{
              formulaIds: ["F12"],
              steps: ["Kleine Schritte siehst du oft erst nach mehreren Trainings, weil Gewicht und Wiederholungen gerundet werden."],
            }}
          />
        </div>
      )}
      {rises.length > 0 && (
        <div className="flex items-start gap-1">
          <div className="flex-1">
            <Notice messages={rises.map(riseText)} />
          </div>
          <InfoButton
            title="Hinweise auf große Anstiege"
            explanation={{
              formulaIds: ["F8"],
              steps: ["Das ist nur ein Hinweis. Dein Plan bleibt, wie du ihn eingibst."],
            }}
          />
        </div>
      )}
    </>
  );
}
