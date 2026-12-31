import { daysAfterStart, isIsoDate, today } from "../../data/dates";
import type { PlanDay } from "../../data/schema";
import { Choice } from "../../ui/fields";
import { Panel } from "../../ui/layout";
import { Stepper } from "../../ui/Stepper";
import { InfoButton } from "../sources/InfoButton";
import {
  appointmentLabel,
  NO_SHIFT,
  SHIFT_PRESETS,
  shiftKey,
  type ShiftDraft,
  type ShiftDrafts,
} from "./dayShiftDraft";

const INTENSITY_STEP = 0.025;
const VOLUME_STEP = 0.05;

const USE_OPTIONS = [
  { value: "same", label: "Alle Tage gleich" },
  { value: "different", label: "Unterschiedlich" },
] as const;

interface DayShiftsPanelProps {
  days: PlanDay[];
  startDate: string;
  isFree: boolean;
  /** null = alle Tage gleich. */
  shifts: ShiftDrafts | null;
  onChange: (shifts: ShiftDrafts | null) => void;
}

/** Abweichungen einzelner Tage vom Wochenwert. */
export function DayShiftsPanel({
  days,
  startDate,
  isFree,
  shifts,
  onChange,
}: DayShiftsPanelProps) {
  const firstDay = isIsoDate(startDate) ? startDate : today();
  const all = days.flatMap((day) => day.weekdays.map((weekday) => ({ day, weekday })));
  const appointments = isFree
    ? all
    : all.sort(
        (a, b) => daysAfterStart(firstDay, a.weekday) - daysAfterStart(firstDay, b.weekday),
      );

  return (
    <Panel title="Tage innerhalb der Woche">
      <Choice
        legend="Belastung an den Trainingstagen"
        value={shifts ? "different" : "same"}
        options={USE_OPTIONS}
        onChange={(value) => onChange(value === "different" ? {} : null)}
      />
      {shifts && (
        <>
          <p className="text-sm text-muted">
            Abweichung vom Wochenwert: Intensität in Prozentpunkten, Volumen in Prozent. Sie gilt in
            jeder Woche und für alle Übungen des Tages. Das Diagramm oben
            zeigt weiterhin den Wochenwert.
          </p>
          {appointments.map(({ day, weekday }) => {
            const key = shiftKey(day.id, weekday);
            return (
              <ShiftEditor
                key={key}
                title={appointmentLabel(day, weekday, isFree)}
                shift={shifts[key] ?? NO_SHIFT}
                onChange={(shift) => onChange({ ...shifts, [key]: shift })}
              />
            );
          })}
          <InfoButton
            title="Schwere und leichte Tage"
            explanation={{
              formulaIds: ["F11"],
              steps: [
                "Intensität: Bei 75 % in dieser Woche ergeben +5 Prozentpunkte 80 % des ORM.",
                "Volumen: Bei 2.000 kg in dieser Woche ergeben −10 % 1.800 kg.",
              ],
            }}
          >
            <span className="text-sm">So wird gerechnet</span>
          </InfoButton>
        </>
      )}
    </Panel>
  );
}

interface ShiftEditorProps {
  title: string;
  shift: ShiftDraft;
  onChange: (shift: ShiftDraft) => void;
}

function ShiftEditor({ title, shift, onChange }: ShiftEditorProps) {
  const preset = SHIFT_PRESETS.find(
    (candidate) =>
      candidate.shift.intensity === shift.intensity && candidate.shift.volume === shift.volume,
  );
  return (
    <section className="space-y-3 border-t border-line pt-4" aria-label={title}>
      <Choice
        legend={title}
        // Bei eigenen Werten ist keine Vorlage markiert.
        value={preset?.value ?? "own"}
        options={SHIFT_PRESETS}
        onChange={(value) => {
          const chosen = SHIFT_PRESETS.find((candidate) => candidate.value === value);
          if (chosen) onChange(chosen.shift);
        }}
      />
      <Stepper
        label="Intensität"
        unit="Pkt."
        step={INTENSITY_STEP}
        isPercent
        allowNegative
        value={shift.intensity}
        onChange={(intensity) => onChange({ ...shift, intensity })}
      />
      <Stepper
        label="Volumen"
        unit="%"
        step={VOLUME_STEP}
        isPercent
        allowNegative
        value={shift.volume}
        onChange={(volume) => onChange({ ...shift, volume })}
      />
    </section>
  );
}
