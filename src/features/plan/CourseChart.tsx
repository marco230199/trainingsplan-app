import {
  Area,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPercent } from "../../engine/format";
import type { PlanWeekCourse } from "../../engine/plan/course";
import { ValueTable } from "../analytics/TimeChart";

const CHART_HEIGHT_PX = 130;
const AXIS_WIDTH_PX = 48;
const FONT_SIZE_PX = 12;
const TICK_COUNT = 3;
const MAX_WEEK_TICKS = 5;
const MIN_TICK_GAP_PX = 24;
const HALF_STEP = 0.5;
const BAND_OPACITY = 0.25;

interface Measure {
  title: string;
  color: string;
  /** Untere und obere Grenze. Ohne Auslosung sind beide gleich. */
  range: (course: PlanWeekCourse) => [number, number];
}

/** Zwei getrennte Diagramme, weil sich die Prozentwerte auf Verschiedenes beziehen. */
const MEASURES: readonly Measure[] = [
  {
    title: "Intensität in % des ORM",
    color: "var(--series-1)",
    range: ({ intensityMin, intensityMax }) => [intensityMin, intensityMax],
  },
  {
    title: "Volumen in % des Startvolumens",
    color: "var(--series-2)",
    range: ({ volumeShare }) => [volumeShare, volumeShare],
  },
];

interface CourseChartProps {
  course: PlanWeekCourse[];
  /** Punkte pro Woche, einer je Training. */
  perWeek?: number | undefined;
}

/** Geplanter Verlauf von Intensität und Volumen. Senkrechte Linien trennen die Abschnitte. */
export default function CourseChart({ course, perWeek = 1 }: CourseChartProps) {
  return (
    <div className="space-y-3">
      {MEASURES.map((measure) => (
        <MeasureChart key={measure.title} measure={measure} course={course} perWeek={perWeek} />
      ))}
      <ValueTable
        title="Verlauf"
        head={["Woche", "Intensität", "Volumen"]}
        rows={course.map((entry) => [
          placeOf(entry.week, perWeek),
          formatRange([entry.intensityMin, entry.intensityMax]),
          formatPercent(entry.volumeShare),
        ])}
      />
    </div>
  );
}

/** „3“ oder bei mehreren Trainings pro Woche „3, 2. Training“. */
function placeOf(week: number, perWeek: number): string {
  const index = Math.round(week * perWeek);
  const number = String(Math.floor(index / perWeek) + 1);
  return perWeek === 1 ? number : `${number}, ${(index % perWeek) + 1}. Training`;
}

/** Nur ganze Wochen, die es im Plan gibt, höchstens fünf Beschriftungen. */
function weekTicks(lastPoint: number): number[] {
  const weeks = Math.floor(lastPoint);
  const step = Math.ceil(weeks / MAX_WEEK_TICKS);
  return Array.from({ length: Math.ceil(weeks / step) }, (_, index) => 1 + index * step);
}

interface MeasureChartProps {
  measure: Measure;
  course: PlanWeekCourse[];
  perWeek: number;
}

function MeasureChart({ measure, course, perWeek }: MeasureChartProps) {
  const { title, color, range } = measure;
  const points = course.map((entry) => ({ week: entry.week + 1, range: range(entry) }));
  const firstWeeks = course.filter(
    (entry, index) => index > 0 && entry.blockIndex !== course[index - 1]?.blockIndex,
  );
  return (
    <figure>
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div role="img" aria-label={`Diagramm: ${title}. Alle Werte stehen darunter als Tabelle.`}>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT_PX}>
          <ComposedChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="week"
              type="number"
              domain={[1, Math.max(points.at(-1)?.week ?? 1, 2)]}
              ticks={weekTicks(points.at(-1)?.week ?? 1)}
              minTickGap={MIN_TICK_GAP_PX}
              tickFormatter={(week: number) => `W${week}`}
              tick={{ fill: "var(--muted)", fontSize: FONT_SIZE_PX }}
              stroke="var(--line)"
              tickLine={false}
            />
            <YAxis
              width={AXIS_WIDTH_PX}
              domain={["auto", "auto"]}
              tickCount={TICK_COUNT}
              tickFormatter={(share: number) => formatPercent(share, 0)}
              tick={{ fill: "var(--muted)", fontSize: FONT_SIZE_PX }}
              axisLine={false}
              tickLine={false}
            />
            {firstWeeks.map(({ week }) => (
              <ReferenceLine
                key={week}
                x={week + 1 - HALF_STEP / perWeek}
                stroke="var(--muted)"
                strokeDasharray="4 4"
              />
            ))}
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--muted)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const point = payload?.[0]?.payload as (typeof points)[number] | undefined;
                if (!active || !point) return null;
                return (
                  <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-md">
                    <p className="text-muted">Woche {placeOf(point.week - 1, perWeek)}</p>
                    <strong>{formatRange(point.range)}</strong>
                  </div>
                );
              }}
            />
            <Area
              dataKey="range"
              type="linear"
              isAnimationActive={false}
              stroke={color}
              strokeWidth={2}
              fill={color}
              fillOpacity={BAND_OPACITY}
              dot={points.length === 1 ? { r: 4, fill: color, fillOpacity: 1 } : false}
              activeDot={{ r: 5, fill: color, stroke: "var(--surface)", strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

function formatRange([min, max]: [number, number]): string {
  return min === max ? formatPercent(min) : `${formatPercent(min)} bis ${formatPercent(max)}`;
}
