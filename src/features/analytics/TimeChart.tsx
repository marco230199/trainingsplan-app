import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate, today, type IsoDate } from "../../data/dates";

const CHART_HEIGHT_PX = 220;
const AXIS_WIDTH_PX = 52;
const MAX_DATE_TICKS = 4;
const SINGLE_POINT_PADDING_MS = 3 * 24 * 60 * 60 * 1000;
const FONT_SIZE_PX = 12;

export interface ChartRow {
  date: IsoDate;
  first: number | null;
  second: number | null;
}

export interface ChartSeries {
  label: string;
  /** Einzelne Messwerte ohne Verbindungslinie. */
  onlyPoints?: boolean;
}

interface TimeChartProps {
  title: string;
  rows: ChartRow[];
  /** Die erste Reihe ist das, was gemacht oder gemessen wurde, die zweite das Geplante. */
  first: ChartSeries;
  second: ChartSeries;
  format: (value: number) => string;
  formatAxis: (value: number) => string;
  startAtZero?: boolean;
}

const COLORS = { first: "var(--series-1)", second: "var(--series-2)" } as const;

/** Zwei Reihen über die Zeit auf einer gemeinsamen Achse, dazu dieselben Werte als Tabelle. */
export function TimeChart({
  title,
  rows,
  first,
  second,
  format,
  formatAxis,
  startAtZero = false,
}: TimeChartProps) {
  const points = rows
    .filter((row) => row.first !== null || row.second !== null)
    .map((row) => ({ ...row, time: Date.parse(row.date) }));
  if (points.length === 0) return <p className="text-muted">In diesem Zeitraum gibt es keine Werte.</p>;

  const times = points.map((point) => point.time);
  const start = Math.min(...times);
  const end = Math.max(...times);
  const domain: [number, number] =
    start === end ? [start - SINGLE_POINT_PADDING_MS, end + SINGLE_POINT_PADDING_MS] : [start, end];
  const now = Date.parse(today());

  return (
    <figure>
      <Legend first={first} second={second} />
      <div role="img" aria-label={`Diagramm: ${title}. Alle Werte stehen darunter als Tabelle.`}>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT_PX}>
          <LineChart data={points} margin={{ top: 28, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="time"
              type="number"
              scale="time"
              domain={domain}
              ticks={dateTicks([...new Set(times)])}
              tickFormatter={shortDate}
              tick={{ fill: "var(--muted)", fontSize: FONT_SIZE_PX }}
              stroke="var(--line)"
              tickLine={false}
            />
            <YAxis
              width={AXIS_WIDTH_PX}
              domain={startAtZero ? [0, "auto"] : ["auto", "auto"]}
              tickFormatter={formatAxis}
              tick={{ fill: "var(--muted)", fontSize: FONT_SIZE_PX }}
              axisLine={false}
              tickLine={false}
            />
            {now > domain[0] && now < domain[1] && (
              <ReferenceLine
                x={now}
                stroke="var(--muted)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
                label={{ value: "heute", position: "top", fill: "var(--muted)", fontSize: FONT_SIZE_PX }}
              />
            )}
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--muted)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as ChartRow | undefined;
                if (!active || !row) return null;
                return <ChartTooltip row={row} first={first} second={second} format={format} />;
              }}
            />
            {(["second", "first"] as const).map((key) => {
              const { onlyPoints = false } = key === "first" ? first : second;
              return (
                <Line
                  key={key}
                  dataKey={key}
                  type="linear"
                  connectNulls
                  isAnimationActive={false}
                  stroke={COLORS[key]}
                  strokeWidth={onlyPoints ? 0 : 2}
                  dot={
                    key === "first" || points.length === 1
                      ? { r: 4, fill: COLORS[key], stroke: "var(--surface)", strokeWidth: 2 }
                      : false
                  }
                  activeDot={{ r: 5, fill: COLORS[key], stroke: "var(--surface)", strokeWidth: 2 }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ValueTable
        title={title}
        head={["Datum", first.label, second.label]}
        rows={points.map((point) => [
          formatDate(point.date),
          point.first === null ? "–" : format(point.first),
          point.second === null ? "–" : format(point.second),
        ])}
      />
    </figure>
  );
}

/** Höchstens vier vorhandene Tage, gleichmäßig über die Reihe verteilt. */
function dateTicks(times: number[]): number[] {
  if (times.length <= MAX_DATE_TICKS) return times;
  const lastIndex = times.length - 1;
  return Array.from({ length: MAX_DATE_TICKS }, (_, index) =>
    Math.round((index * lastIndex) / (MAX_DATE_TICKS - 1)),
  ).flatMap((position) => times[position] ?? []);
}

function shortDate(time: number): string {
  return new Date(time).toLocaleDateString("de-DE", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
  });
}

function SeriesKey({ color, onlyPoints }: { color: string; onlyPoints: boolean }) {
  return (
    <span
      aria-hidden
      className={onlyPoints ? "size-2.5 rounded-full" : "h-0.5 w-4 rounded-full"}
      style={{ background: color }}
    />
  );
}

export function Legend({ first, second }: { first: ChartSeries; second: ChartSeries }) {
  return (
    <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {([first, second] as const).map((series, index) => (
        <span key={series.label} className="inline-flex items-center gap-2">
          <SeriesKey
            color={index === 0 ? COLORS.first : COLORS.second}
            onlyPoints={series.onlyPoints ?? false}
          />
          {series.label}
        </span>
      ))}
    </figcaption>
  );
}

interface ChartTooltipProps {
  row: ChartRow;
  first: ChartSeries;
  second: ChartSeries;
  format: (value: number) => string;
}

function ChartTooltip({ row, first, second, format }: ChartTooltipProps) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-md">
      <p className="text-muted">{formatDate(row.date)}</p>
      {(["first", "second"] as const).map((key) => {
        const value = row[key];
        const series = key === "first" ? first : second;
        return (
          value !== null && (
            <p key={key} className="flex items-center gap-2">
              <SeriesKey color={COLORS[key]} onlyPoints={series.onlyPoints ?? false} />
              <strong>{format(value)}</strong>
              <span className="text-muted">{series.label}</span>
            </p>
          )
        );
      })}
    </div>
  );
}

interface ValueTableProps {
  title: string;
  head: string[];
  rows: string[][];
}

/** Dieselben Werte zum Nachlesen, auch für Screenreader. */
export function ValueTable({ title, head, rows }: ValueTableProps) {
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center text-accent">
        Als Tabelle
        <span className="sr-only">: {title}</span>
      </summary>
      <div className="max-h-80 overflow-y-auto">
        <table className="w-full text-right text-sm">
          <thead className="sticky top-0 bg-surface text-muted">
            <tr>
              {head.map((label, index) => (
                <th
                  key={label}
                  scope="col"
                  className={`py-1 font-medium ${index === 0 ? "text-left" : ""}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-line">
                {row.map((cell, index) => (
                  <td key={index} className={`py-1 ${index === 0 ? "text-left" : ""}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
