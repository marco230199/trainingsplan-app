import { ALL_FORMULAS } from "../../engine/formulas";
import { SOURCES, type Source } from "../../engine/sources";
import type { FormulaMeta } from "../../engine/types";
import { EvidenceBadge } from "./EvidenceBadge";

export function FormulaDetails({ formula }: { formula: FormulaMeta }) {
  const sources = SOURCES.filter((source) => formula.sourceIds.includes(source.id));
  return (
    <div className="space-y-3">
      <p>{formula.description}</p>
      <p className="rounded-lg bg-paper px-3 py-2 text-sm wrap-break-word">{formula.expression}</p>
      <div>
        <h4 className="font-semibold">Wie gut gestützt?</h4>
        <EvidenceBadge evidence={formula.evidence} />
        {formula.evidenceParts && (
          <ul className="mt-1 space-y-1 text-sm">
            {formula.evidenceParts.map((part) => (
              <li
                key={part.aspect}
                className="flex justify-between gap-4 border-t border-line pt-1"
              >
                <span>{part.aspect}</span>
                <EvidenceBadge evidence={part.evidence} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h4 className="font-semibold">Wofür gilt das?</h4>
        <p className="text-sm">{formula.validity}</p>
      </div>
      <div>
        <h4 className="font-semibold">Quellen</h4>
        {sources.length === 0 ? (
          <p className="text-sm">Keine Studie, eigene Annahme.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {sources.map((source) => (
              <li key={source.id}>
                <SourceLinks source={source} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function SourceLinks({ source }: { source: Source }) {
  return (
    <>
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        className="text-accent underline underline-offset-2"
      >
        {source.id}: {source.citation}
      </a>
      {source.preprintUrl && (
        <>
          {" · "}
          <a
            href={source.preprintUrl}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline underline-offset-2"
          >
            Preprint
          </a>
        </>
      )}
      {!source.peerReviewed && <span className="text-notice"> (ohne Peer-Review)</span>}
    </>
  );
}

export function getFormula(id: string): FormulaMeta {
  const formula = ALL_FORMULAS.find((candidate) => candidate.id === id);
  if (!formula) throw new Error(`Unbekannte Formel: ${id}`);
  return formula;
}
