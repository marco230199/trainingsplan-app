import type { Evidence } from "../../engine/types";

/** Voller, halber und leerer Kreis: je voller, desto besser gestützt. */
const FILL: Record<Evidence, string> = {
  belegt: "bg-current",
  abgeleitet: "bg-linear-to-r from-current from-50% to-transparent to-50%",
  annahme: "",
};

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
      <span
        aria-hidden
        className={`size-3 rounded-full border-2 border-current ${FILL[evidence]}`}
      />
      {evidence}
    </span>
  );
}
