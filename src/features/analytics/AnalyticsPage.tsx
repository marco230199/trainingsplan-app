import { useMemo, useState } from "react";
import { addDays, today, type IsoDate } from "../../data/dates";
import { repositories } from "../../data/repositories";
import type { ExerciseRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { formatKg, formatNumber, formatPercent } from "../../engine/format";
import { SelectField } from "../../ui/fields";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { InfoButton } from "../sources/InfoButton";
import {
  exercisesWithData,
  feelingsOf,
  mondayOf,
  trainingPoints,
  type AnalyticsData,
} from "./analyze";
import { FeelingPanel } from "./FeelingPanel";
import { MuscleWeek } from "./MuscleWeek";
import { TimeChart } from "./TimeChart";

const RANGES = [
  { value: "all", label: "Alles", days: null },
  { value: "4", label: "± 4 Wochen", days: 28 },
  { value: "12", label: "± 12 Wochen", days: 84 },
] as const;

type RangeId = (typeof RANGES)[number]["value"];

export default function AnalyticsPage() {
  const planned = useLive(repositories.plans.allSessions);
  const trainings = useLive(repositories.trainings.list);
  const sets = useLive(repositories.trainings.allSets);
  const orms = useLive(repositories.orms.list);
  const exercises = useLive(repositories.exercises.list);
  const data = useMemo<AnalyticsData | null>(
    () =>
      planned && trainings && sets && orms
        ? {
            planned,
            sets,
            orms,
            finished: trainings.filter((training) => training.finishedAt !== null),
          }
        : null,
    [planned, trainings, sets, orms],
  );
  if (!data || !exercises) return <Loading />;

  const available = exercisesWithData(data, exercises);
  return (
    <>
      <PageTitle>Auswertung</PageTitle>
      {available.length === 0 ? (
        <p>
          Noch nichts auszuwerten.{" "}
          <a href="#/plaene/neu" className="text-accent underline underline-offset-2">
            Erstelle einen Plan
          </a>{" "}
          oder trage ein Training ein.
        </p>
      ) : (
        <AnalyticsView data={data} exercises={exercises} available={available} />
      )}
    </>
  );
}

interface AnalyticsViewProps {
  data: AnalyticsData;
  exercises: ExerciseRecord[];
  available: ExerciseRecord[];
}

function AnalyticsView({ data, exercises, available }: AnalyticsViewProps) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [rangeId, setRangeId] = useState<RangeId>("all");
  const [weekStart, setWeekStart] = useState(() => mondayOf(today()));

  const exercise = available.find(({ id }) => id === chosenId) ?? available[0];
  const days = RANGES.find(({ value }) => value === rangeId)?.days ?? null;
  const isInRange = (date: IsoDate) =>
    days === null || (date >= addDays(today(), -days) && date <= addDays(today(), days));

  return (
    <>
      <Panel title="Sätze pro Muskelgruppe und Woche">
        <MuscleWeek
          data={data}
          exercises={exercises}
          weekStart={weekStart}
          onWeekChange={setWeekStart}
        />
      </Panel>
      {exercise && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3">
            <SelectField
              label="Übung"
              value={exercise.id}
              options={available.map(({ id, name }) => ({ value: id, label: name }))}
              onChange={setChosenId}
            />
            <SelectField
              label="Zeitraum"
              value={rangeId}
              options={RANGES}
              onChange={setRangeId}
            />
          </div>
          <ExerciseCharts data={data} exercise={exercise} isInRange={isInRange} />
        </>
      )}
    </>
  );
}

interface ExerciseChartsProps {
  data: AnalyticsData;
  exercise: ExerciseRecord;
  isInRange: (date: IsoDate) => boolean;
}

function ExerciseCharts({ data, exercise, isInRange }: ExerciseChartsProps) {
  const points = trainingPoints(data, exercise.id).filter(({ date }) => isInRange(date));
  const forecast = points.flatMap(({ date, planned }) =>
    planned ? [{ date, first: null, second: planned.ormKg }] : [],
  );
  const measured = data.orms
    .filter((entry) => entry.exerciseId === exercise.id && isInRange(entry.date))
    .map((entry) => ({ date: entry.date, first: entry.ormKg, second: null }));
  const usesBodyweight = exercise.bodyweightFactor > 0;
  const loadNote = usesBodyweight ? " Das Körpergewicht zählt mit." : "";
  const sideNote = exercise.unilateral ? " Alle Werte gelten pro Seite." : "";

  return (
    <>
      <FeelingPanel
        exerciseName={exercise.name}
        entries={feelingsOf(data, exercise.id).filter(({ date }) => isInRange(date))}
      />
      <Panel title={`${exercise.name}: Volumen pro Training`}>
        <TimeChart
          title="Volumen pro Training"
          rows={points.map(({ date, planned, performed }) => ({
            date,
            first: performed?.volumeKg ?? null,
            second: planned?.plannedVolumeKg ?? null,
          }))}
          first={{ label: "Absolviert" }}
          second={{ label: "Geplant" }}
          format={(value) => formatKg(value, 0)}
          formatAxis={(value) => formatNumber(value, 0)}
          startAtZero
        />
        <InfoButton
          title="Volumen"
          explanation={{
            formulaIds: ["F5", "F10"],
            steps: [
              `Absolviert: Summe aus Wiederholungen × Gewicht aller erledigten Sätze, ohne Aufwärmsätze.${loadNote}${sideNote}`,
              "Einfaches Tracking: Mit der Bewertung zählen alle Sätze mit den angezeigten Werten als geschafft, auch bei „Zu schwer“.",
              "Geplant: Volumen aus deinem Plan.",
            ],
          }}
        >
          <span className="text-sm">Volumen in kg</span>
        </InfoButton>
      </Panel>
      <Panel title={`${exercise.name}: Intensität pro Training`}>
        <TimeChart
          title="Intensität pro Training"
          rows={points.map(({ date, planned, performed }) => ({
            date,
            first: performed?.intensity ?? null,
            second: planned?.actualIntensity ?? null,
          }))}
          first={{ label: "Absolviert" }}
          second={{ label: "Geplant" }}
          format={(value) => formatPercent(value)}
          formatAxis={(value) => formatPercent(value, 0)}
        />
        <InfoButton
          title="Intensität"
          explanation={{
            formulaIds: ["F6", "F10"],
            steps: [
              "Absolviert: Volumen / (Wiederholungen × ORM). Es gilt das ORM, das am Trainingstag gespeichert wurde.",
              "Geplant: Intensität aus deinem Plan nach dem Runden des Gewichts.",
            ],
          }}
        >
          <span className="text-sm">Intensität in % des ORM</span>
        </InfoButton>
      </Panel>
      <Panel title={`${exercise.name}: ORM`}>
        <TimeChart
          title="ORM"
          rows={[...measured, ...forecast].sort((a, b) => a.date.localeCompare(b.date))}
          first={{ label: "Eingetragen", onlyPoints: true }}
          second={{ label: "Prognose" }}
          format={(value) => formatKg(value, 1)}
          formatAxis={(value) => formatNumber(value, 1)}
        />
        <InfoButton
          title="ORM-Prognose"
          explanation={{
            formulaIds: ["F3"],
            steps: [
              "Die Linie ist eine Prognose, keine Messung.",
              `Die Punkte sind deine eingetragenen ORM-Werte.${usesBodyweight ? " Gezeigt ist die Systemlast inklusive Körpergewicht." : ""}`,
            ],
          }}
        >
          <span className="text-sm">ORM in kg</span>
        </InfoButton>
      </Panel>
    </>
  );
}
