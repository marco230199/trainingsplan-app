import { formatNumber } from "../../engine/format";
import type { AnyParamSet } from "../../engine/modes";
import type { ParamField } from "../../engine/types";
import { NumberField } from "../../ui/fields";
import { checkParams } from "./checkParams";
import { InfoButton } from "../sources/InfoButton";
import { getFormula } from "../sources/FormulaDetails";

const PERCENT = 100;

interface ParamFieldsProps {
  set: AnyParamSet;
  params: Record<string, number | null>;
  onChange: (key: string, value: number | null) => void;
}

/** Alle Parameter eines Modus oder für den ganzen Plan, gruppiert nach Formel. */
export function ParamFields({ set, params, onChange }: ParamFieldsProps) {
  const problems = new Map(checkParams(set, params).map(({ key, message }) => [key, message]));
  const formulaIds = [...new Set(set.paramFields.map((field) => field.formulaId))];

  return formulaIds.map((formulaId) => {
    const formula = getFormula(formulaId);
    return (
      <section key={formulaId} className="border-t border-line pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="font-semibold">{formula.name}</h3>
          <InfoButton title={formula.name} explanation={{ formulaIds: [formulaId], steps: [] }} />
        </div>
        <div className="space-y-4">
          {set.paramFields
            .filter((field) => field.formulaId === formulaId)
            .map((field) => {
              const defaultValue = set.defaults[field.key] ?? 0;
              return (
                <NumberField
                  key={field.key}
                  label={field.label}
                  unit={field.unit}
                  isPercent={field.isPercent}
                  value={params[field.key] ?? null}
                  onChange={(value) => onChange(field.key, value)}
                  error={problems.get(field.key)}
                  hint={
                    <>
                      <p>{field.explanation}</p>
                      <p>
                        Standard: {describeDefault(field, defaultValue)}
                        {params[field.key] !== defaultValue && (
                          <button
                            type="button"
                            className="ml-2 min-h-8 text-accent underline underline-offset-2"
                            onClick={() => onChange(field.key, defaultValue)}
                          >
                            Zurücksetzen
                            <span className="sr-only">: {field.label}</span>
                          </button>
                        )}
                      </p>
                    </>
                  }
                />
              );
            })}
        </div>
      </section>
    );
  });
}

function describeDefault(field: ParamField, value: number): string {
  return `${formatNumber(field.isPercent ? value * PERCENT : value)} ${field.unit}`;
}
