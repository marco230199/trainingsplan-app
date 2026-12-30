import type { ReactNode } from "react";
import { NumberField } from "./fields";

interface StepperProps {
  label: string;
  unit: string;
  step: number;
  value: number | null;
  error?: string | undefined;
  hint?: ReactNode;
  isPercent?: boolean;
  /** Erlaubt Werte unter 0, z. B. für Abweichungen. */
  allowNegative?: boolean;
  onChange: (value: number | null) => void;
}

/** Zahlenfeld mit großen Tasten für den Daumen. */
export function Stepper({
  label,
  unit,
  step,
  value,
  error,
  hint,
  isPercent = false,
  allowNegative = false,
  onChange,
}: StepperProps) {
  const changeBy = (difference: number) => {
    const changed = Number(((value ?? 0) + difference).toFixed(6));
    onChange(allowNegative ? changed : Math.max(0, changed));
  };
  const buttonClass = "mt-7 size-14 shrink-0 rounded-lg border border-line text-2xl font-semibold";
  return (
    <div className="flex items-start gap-2">
      <button
        type="button"
        className={buttonClass}
        aria-label={`${label} verringern`}
        onClick={() => changeBy(-step)}
      >
        −
      </button>
      <div className="flex-1 [&_input]:min-h-14 [&_input]:text-xl [&_input]:font-semibold">
        <NumberField
          label={label}
          unit={unit}
          value={value}
          error={error}
          hint={hint}
          isPercent={isPercent}
          allowNegative={allowNegative}
          onChange={onChange}
        />
      </div>
      <button
        type="button"
        className={buttonClass}
        aria-label={`${label} erhöhen`}
        onClick={() => changeBy(step)}
      >
        +
      </button>
    </div>
  );
}
