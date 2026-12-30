import { useState, type ReactNode } from "react";
import type { Explanation } from "../../engine/types";
import { Dialog } from "../../ui/Dialog";
import { FormulaDetails, getFormula } from "./FormulaDetails";

interface InfoButtonProps {
  title: string;
  explanation: Explanation;
  /** Beschriftung neben dem Symbol, z. B. der berechnete Wert. */
  children?: ReactNode;
  className?: string;
}

/** Info-Symbol an einem berechneten Wert: Rechenweg, Formel, Evidenz und Quelle. */
export function InfoButton({ title, explanation, children, className = "" }: InfoButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`inline-flex min-h-11 min-w-11 items-center gap-1.5 text-left ${className}`}
      >
        {children}
        <span
          aria-hidden
          className="flex size-5 shrink-0 items-center justify-center rounded-full border border-accent text-xs font-bold text-accent"
        >
          i
        </span>
        <span className="sr-only">Rechenweg: {title}</span>
      </button>
      {isOpen && (
        <Dialog title={title} onClose={() => setIsOpen(false)}>
          {explanation.steps.length > 0 && (
            <ol className="mb-4 space-y-2 border-l-2 border-accent pl-3">
              {explanation.steps.map((step) => (
                <li key={step} className="wrap-break-word">
                  {step}
                </li>
              ))}
            </ol>
          )}
          {explanation.formulaIds.map((id) => {
            const formula = getFormula(id);
            return (
              <section key={id} className="mt-4 border-t border-line pt-4">
                <h3 className="mb-2 text-lg font-semibold">
                  {formula.id}: {formula.name}
                </h3>
                <FormulaDetails formula={formula} />
              </section>
            );
          })}
        </Dialog>
      )}
    </>
  );
}
