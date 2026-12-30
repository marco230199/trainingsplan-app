import { useId, useState, type ReactNode } from "react";
import { parseNumber } from "./parseNumber";

const PERCENT = 100;
const MAX_FIELD_DECIMALS = 6;

interface FieldFrameProps {
  label: string;
  /** Für enge Tabellen mit Spaltenköpfen: Beschriftung nur für Screenreader, weniger Rand. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | undefined;
  children: (ids: { inputId: string; describedBy: string }) => ReactNode;
}

function FieldFrame({ label, hideLabel = false, hint, error, children }: FieldFrameProps) {
  const inputId = useId();
  const describedBy = `${inputId}-hint`;
  return (
    <div>
      <label htmlFor={inputId} className={hideLabel ? "sr-only" : "mb-1 block font-medium"}>
        {label}
      </label>
      {children({ inputId, describedBy })}
      <div id={describedBy} className="mt-1 text-sm text-muted">
        {error && <p className="text-danger">{error}</p>}
        {hint}
      </div>
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  hideLabel?: boolean;
  value: number | null;
  /** null = leer oder keine Zahl. */
  onChange: (value: number | null) => void;
  unit?: string;
  hint?: ReactNode;
  error?: string | undefined;
  /** Zeigt Anteile in Prozent: 0,75 erscheint als 75. */
  isPercent?: boolean;
  /** Zeigt am Handy die volle Tastatur, weil dem Ziffernblock des iPhones das Minus fehlt. */
  allowNegative?: boolean;
}

export function NumberField({
  label,
  hideLabel = false,
  value,
  onChange,
  unit,
  hint,
  error,
  isPercent = false,
  allowNegative = false,
}: NumberFieldProps) {
  const read = (text: string) => {
    const parsed = parseNumber(text);
    return parsed !== null && isPercent ? parsed / PERCENT : parsed;
  };
  const [text, setText] = useState(() => toFieldText(value, isPercent));
  // Der getippte Text bleibt stehen (z. B. "10,"), solange er zum Wert passt.
  // Ändert sich der Wert von außen, etwa durch "Zurücksetzen", gilt der neue Wert.
  const shownText = read(text) === value ? text : toFieldText(value, isPercent);

  return (
    <FieldFrame label={label} hideLabel={hideLabel} hint={hint} error={error}>
      {({ inputId, describedBy }) => (
        <div className="relative">
          <input
            id={inputId}
            aria-describedby={describedBy}
            aria-invalid={error !== undefined}
            className={hideLabel ? "control pr-7 pl-2" : "control pr-16"}
            inputMode={allowNegative ? "text" : "decimal"}
            autoComplete="off"
            value={shownText}
            onChange={(event) => {
              setText(event.target.value);
              onChange(read(event.target.value));
            }}
          />
          {unit && (
            <span className={`pointer-events-none absolute inset-y-0 flex items-center text-muted ${hideLabel ? "right-2" : "right-3"}`}>
              {unit}
            </span>
          )}
        </div>
      )}
    </FieldFrame>
  );
}

function toFieldText(value: number | null, isPercent: boolean): string {
  if (value === null) return "";
  return (isPercent ? value * PERCENT : value).toLocaleString("de-DE", {
    useGrouping: false,
    maximumFractionDigits: MAX_FIELD_DECIMALS,
  });
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date";
  hint?: ReactNode;
}

export function TextField({ label, value, onChange, type = "text", hint }: TextFieldProps) {
  return (
    <FieldFrame label={label} hint={hint}>
      {({ inputId, describedBy }) => (
        <input
          id={inputId}
          aria-describedby={describedBy}
          type={type}
          className="control"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FieldFrame>
  );
}

interface SelectFieldProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  hint?: ReactNode;
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
}: SelectFieldProps<T>) {
  return (
    <FieldFrame label={label} hint={hint}>
      {({ inputId, describedBy }) => (
        <select
          id={inputId}
          aria-describedby={describedBy}
          className="control"
          value={value}
          onChange={(event) => {
            const chosen = options.find((option) => option.value === event.target.value);
            if (chosen) onChange(chosen.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  );
}

interface ChoiceProps<T extends string> {
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Umschalter für zwei oder drei Möglichkeiten. */
export function Choice<T extends string>({ legend, value, options, onChange }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className="flex gap-1 rounded-lg border border-line p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-center has-checked:bg-accent has-checked:font-semibold has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
