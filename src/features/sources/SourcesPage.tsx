import { formatNumber } from "../../engine/format";
import { ALL_FORMULAS } from "../../engine/formulas";
import { REP_CURVES } from "../../engine/formulas/repCurves";
import { SOURCES } from "../../engine/sources";
import { PageTitle, Panel } from "../../ui/layout";
import { EvidenceBadge } from "./EvidenceBadge";
import { FormulaDetails, SourceLinks } from "./FormulaDetails";

export function SourcesPage() {
  return (
    <>
      <PageTitle back={{ href: "#/mehr", label: "Mehr" }}>Formeln und Quellen</PageTitle>
      <Panel title="So liest du die Angaben">
        <dl className="space-y-2">
          <div>
            <dt>
              <EvidenceBadge evidence="belegt" />
            </dt>
            <dd>Steht so in der Studie.</dd>
          </div>
          <div>
            <dt>
              <EvidenceBadge evidence="abgeleitet" />
            </dt>
            <dd>Aus Studienergebnissen berechnet oder übertragen.</dd>
          </div>
          <div>
            <dt>
              <EvidenceBadge evidence="annahme" />
            </dt>
            <dd>Plausibel gewählt, aber nicht durch eine Studie gezeigt.</dd>
          </div>
        </dl>
      </Panel>

      <section className="mb-5 divide-y divide-line rounded-xl border border-line bg-surface">
        {ALL_FORMULAS.map((formula) => (
          <details key={formula.id} className="px-4">
            <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 py-2">
              <h2 className="font-semibold">
                {formula.id}: {formula.name}
              </h2>
              <EvidenceBadge evidence={formula.evidence} />
            </summary>
            <div className="pb-4">
              <FormulaDetails formula={formula} />
              {formula.id === "F1" && <RepTables />}
            </div>
          </details>
        ))}
      </section>

      <Panel title="Studien">
        <ul className="space-y-3">
          {SOURCES.map((source) => (
            <li key={source.id}>
              <SourceLinks source={source} />
              <p className="text-sm text-muted" lang="en">
                {source.title}
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

function RepTables() {
  return Object.values(REP_CURVES).map((curve) => (
    <table key={curve.id} className="mt-4 w-full text-right text-sm">
      <caption className="text-left font-semibold">Kurve „{curve.name}“</caption>
      <thead className="text-muted">
        <tr>
          <th scope="col" className="text-left font-medium">
            % ORM
          </th>
          <th scope="col" className="font-medium">
            Wiederholungen
          </th>
          <th scope="col" className="font-medium">
            Streuung (SD)
          </th>
        </tr>
      </thead>
      <tbody>
        {curve.anchors.map((anchor) => (
          <tr key={anchor.percentOrm} className="border-t border-line">
            <td className="py-1 text-left">{anchor.percentOrm}</td>
            <td>{formatNumber(anchor.reps)}</td>
            <td>{anchor.sd === undefined ? "Definition" : formatNumber(anchor.sd)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ));
}
