import { useState } from "react";
import { newId } from "../../data/id";
import { Button } from "../../ui/Button";
import { NumberField } from "../../ui/fields";
import { InfoButton } from "../sources/InfoButton";
import { fillWeeks, type FillValues, type WeekDraft } from "./weekDraft";

interface WeekTableProps {
  weeks: WeekDraft[];
  maxWeeks: number;
  onChange: (weeks: WeekDraft[]) => void;
}

/** Eine Zeile pro Woche mit Intensität und Volumen. */
export function WeekTable({ weeks, maxWeeks, onChange }: WeekTableProps) {
  const setWeek = (key: string, changes: Partial<WeekDraft>) =>
    onChange(weeks.map((week) => (week.key === key ? { ...week, ...changes } : week)));
  const last = weeks.at(-1);

  return (
    <div className="space-y-3">
      <FillForm weeks={weeks} maxWeeks={maxWeeks} onFill={onChange} />
      <table className="w-full">
        <thead className="text-left text-sm text-muted">
          <tr>
            <th scope="col" className="w-10 font-medium">
              Wo.
            </th>
            <th scope="col" className="font-medium">
              Intensität (ORM)
            </th>
            <th scope="col" className="font-medium">
              Volumen (Start)
            </th>
            <th scope="col" className="w-11">
              <span className="sr-only">Entfernen</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, index) => (
            <tr key={week.key}>
              <th scope="row" className="text-left font-medium">
                {index + 1}
              </th>
              <td className="py-1 pr-2">
                <NumberField
                  hideLabel
                  isPercent
                  label={`Intensität in Woche ${index + 1}`}
                  unit="%"
                  value={week.intensity}
                  onChange={(intensity) => setWeek(week.key, { intensity })}
                />
              </td>
              <td className="py-1">
                <NumberField
                  hideLabel
                  isPercent
                  label={`Volumen in Woche ${index + 1}`}
                  unit="%"
                  value={week.volumeShare}
                  onChange={(volumeShare) => setWeek(week.key, { volumeShare })}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="size-11 text-lg text-danger"
                  aria-label={`Woche ${index + 1} entfernen`}
                  onClick={() => onChange(weeks.filter(({ key }) => key !== week.key))}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {weeks.length < maxWeeks && (
        <Button
          className="w-full"
          onClick={() =>
            onChange([
              ...weeks,
              {
                key: newId(),
                intensity: last?.intensity ?? null,
                volumeShare: last?.volumeShare ?? null,
              },
            ])
          }
        >
          Woche hinzufügen
        </Button>
      )}
    </div>
  );
}

type FillDraft = Record<keyof FillValues, number | null>;

const FILL_FIELDS: readonly { key: keyof FillValues; label: string }[] = [
  { key: "intensityStart", label: "Intensität am Anfang" },
  { key: "intensityEnd", label: "Intensität am Ende" },
  { key: "volumeStart", label: "Volumen am Anfang" },
  { key: "volumeEnd", label: "Volumen am Ende" },
];

interface FillFormProps {
  weeks: WeekDraft[];
  maxWeeks: number;
  onFill: (weeks: WeekDraft[]) => void;
}

/** Füllt die Tabelle aus Anfangs- und Endwerten, damit man nicht jede Woche tippen muss. */
function FillForm({ weeks, maxWeeks, onFill }: FillFormProps) {
  const [draft, setDraft] = useState<FillDraft>(() => ({
    weeks: weeks.length,
    intensityStart: weeks[0]?.intensity ?? null,
    intensityEnd: weeks.at(-1)?.intensity ?? null,
    volumeStart: weeks[0]?.volumeShare ?? null,
    volumeEnd: weeks.at(-1)?.volumeShare ?? null,
  }));
  const values = checkFillDraft(draft, maxWeeks);

  return (
    <details className="rounded-lg border border-line px-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-medium">
        Wochen automatisch füllen
      </summary>
      <div className="space-y-3 pb-3">
        <NumberField
          label="Anzahl der Wochen"
          unit="Wo."
          value={draft.weeks}
          onChange={(count) => setDraft({ ...draft, weeks: count })}
        />
        <div className="grid grid-cols-2 items-end gap-3">
          {FILL_FIELDS.map(({ key, label }) => (
            <NumberField
              key={key}
              label={label}
              unit="%"
              isPercent
              value={draft[key]}
              onChange={(value) => setDraft({ ...draft, [key]: value })}
            />
          ))}
        </div>
        <Button
          className="w-full"
          disabled={values === null}
          onClick={() => values && onFill(fillWeeks(values))}
        >
          Tabelle füllen
        </Button>
        <InfoButton
          title="Wochen automatisch füllen"
          explanation={{
            formulaIds: ["F10"],
            steps: ["Ersetzt alle Wochen der Tabelle. Danach kannst du jede einzeln ändern."],
          }}
        >
          <span className="text-sm">Ersetzt die ganze Tabelle</span>
        </InfoButton>
      </div>
    </details>
  );
}

/** null, solange Werte fehlen oder nicht über 0 liegen. */
function checkFillDraft(draft: FillDraft, maxWeeks: number): FillValues | null {
  const { weeks, intensityStart, intensityEnd, volumeStart, volumeEnd } = draft;
  if (!weeks || !intensityStart || !intensityEnd || !volumeStart || !volumeEnd) return null;
  const values = { weeks, intensityStart, intensityEnd, volumeStart, volumeEnd };
  const allPositive = Object.values(values).every((value) => value > 0);
  return allPositive && Number.isInteger(weeks) && weeks <= maxWeeks ? values : null;
}
