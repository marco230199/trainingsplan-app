import { addDays, formatDate, today, type IsoDate } from "../../data/dates";
import type { ExerciseRecord } from "../../data/schema";
import { formatNumber } from "../../engine/format";
import { InfoButton } from "../sources/InfoButton";
import { mondayOf, muscleSetsInWeek, type AnalyticsData } from "./analyze";
import { ValueTable } from "./TimeChart";

const DAYS_PER_WEEK = 7;
const PERCENT = 100;

interface MuscleWeekProps {
  data: AnalyticsData;
  exercises: ExerciseRecord[];
  weekStart: IsoDate;
  onWeekChange: (weekStart: IsoDate) => void;
}

/** Sätze je Muskelgruppe in einer Kalenderwoche, geplant und absolviert. */
export function MuscleWeek({ data, exercises, weekStart, onWeekChange }: MuscleWeekProps) {
  const rows = muscleSetsInWeek(data, exercises, weekStart);
  const max = Math.max(1, ...rows.flatMap((row) => [row.planned, row.performed]));
  const arrowClass = "size-11 shrink-0 rounded-lg border border-line text-lg";

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={arrowClass}
          aria-label="Woche zurück"
          onClick={() => onWeekChange(addDays(weekStart, -DAYS_PER_WEEK))}
        >
          ←
        </button>
        <p className="text-center" aria-live="polite">
          {weekStart === mondayOf(today()) && <span className="block font-semibold">Diese Woche</span>}
          <span className="text-sm text-muted">
            {formatDate(weekStart)} bis {formatDate(addDays(weekStart, DAYS_PER_WEEK - 1))}
          </span>
        </p>
        <button
          type="button"
          className={arrowClass}
          aria-label="Woche vor"
          onClick={() => onWeekChange(addDays(weekStart, DAYS_PER_WEEK))}
        >
          →
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted">In dieser Woche ist nichts geplant und nichts absolviert.</p>
      ) : (
        <>
          <div className="flex gap-5 text-sm">
            <span className="inline-flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-xs bg-(--series-1)" /> Absolviert
            </span>
            <span className="inline-flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-xs bg-(--series-2)" /> Geplant
            </span>
          </div>
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.muscle}>
                <p className="text-sm">{row.muscle}</p>
                <div className="space-y-0.5">
                  <Bar label="Absolviert" value={row.performed} max={max} color="bg-(--series-1)" />
                  <Bar label="Geplant" value={row.planned} max={max} color="bg-(--series-2)" />
                </div>
              </li>
            ))}
          </ul>
          <ValueTable
            title="Sätze pro Muskelgruppe"
            head={["Muskelgruppe", "Absolviert", "Geplant"]}
            rows={rows.map((row) => [
              row.muscle,
              formatNumber(row.performed),
              formatNumber(row.planned),
            ])}
          />
        </>
      )}
      <InfoButton
        title="Sätze pro Muskelgruppe"
        explanation={{
          formulaIds: ["F8"],
          steps: [
            "Direkt trainierte Muskelgruppen zählen 1 Satz, indirekt trainierte 0,5.",
            "Es zählen erledigte Sätze ohne Aufwärmsätze, mit der aktuellen Zuordnung der Übungen.",
          ],
        }}
      >
        <span className="text-sm">So wird gezählt</span>
      </InfoButton>
    </>
  );
}

interface BarProps {
  label: string;
  value: number;
  max: number;
  color: string;
}

function Bar({ label, value, max, color }: BarProps) {
  return (
    <div className="flex items-center gap-2" title={`${label}: ${formatNumber(value)} Sätze`}>
      <div className="h-3 flex-1">
        <div
          className={`h-full rounded-r-sm ${color}`}
          style={{ width: `${(value / max) * PERCENT}%` }}
        />
      </div>
      <span className="w-9 text-right text-sm leading-none">
        <span className="sr-only">{label}: </span>
        {formatNumber(value)}
      </span>
    </div>
  );
}
