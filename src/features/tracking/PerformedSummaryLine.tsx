import type { LoggedSetRecord } from "../../data/schema";
import { formatKg, formatPercent } from "../../engine/format";
import { summarizeSets } from "../analytics/analyze";
import { InfoButton } from "../sources/InfoButton";

/** Volumen und Intensität der bisher erledigten Sätze einer Übung. */
export function PerformedSummaryLine({ sets }: { sets: LoggedSetRecord[] }) {
  const { sets: count, totalReps, volumeKg, ormKg, intensity } = summarizeSets(sets);
  if (count === 0) return null;
  return (
    <InfoButton
      title="Volumen und Intensität"
      explanation={{
        formulaIds: [],
        steps: [
          `Volumen: ${totalReps} Wiederholungen in ${count} ${count === 1 ? "Satz" : "Sätzen"} ergeben ${formatKg(volumeKg)}. Aufwärmsätze zählen nicht, angerechnetes Körpergewicht zählt mit.`,
          ormKg === null || intensity === null
            ? "Intensität: nicht berechenbar, weil das ORM fehlt oder keine Wiederholung geschafft wurde."
            : `Intensität: ${formatKg(volumeKg)} / (${totalReps} × ORM ${formatKg(ormKg)}) = ${formatPercent(intensity)}`,
          "Das ist eine reine Rechnung nach Definition, dafür braucht es keine Studie.",
        ],
      }}
    >
      <span>
        Volumen {formatKg(volumeKg, 0)}
        {intensity !== null && `, Intensität ${formatPercent(intensity)}`}
      </span>
    </InfoButton>
  );
}
