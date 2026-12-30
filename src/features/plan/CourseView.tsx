import { lazy, Suspense } from "react";
import { largeRises, planCourse, type RiseThresholds } from "../../engine/plan/course";
import type { PlanBlock } from "../../engine/types";
import { Loading, Notice } from "../../ui/layout";
import { InfoButton } from "../sources/InfoButton";
import { riseText } from "./hintText";

/** Die Diagrammbibliothek ist groß und wird deshalb erst bei Bedarf geladen. */
const CourseChart = lazy(() => import("./CourseChart"));

interface CourseViewProps {
  blocks: PlanBlock[];
  /** null, solange die Schwellen in den Planwerten ungültig sind. */
  thresholds: RiseThresholds | null;
}

/** Diagramm des Verlaufs mit Hinweisen auf große Anstiege. */
export function CourseView({ blocks, thresholds }: CourseViewProps) {
  const course = planCourse(blocks);
  const rises = thresholds ? largeRises(course, thresholds) : [];
  return (
    <>
      <Suspense fallback={<Loading />}>
        <CourseChart course={course} />
      </Suspense>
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
