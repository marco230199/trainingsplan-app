/** Stützpunkt: Bei diesem Prozentsatz des ORM sind im Mittel so viele Wiederholungen möglich. */
export interface RepAnchor {
  percentOrm: number;
  reps: number;
  /** Standardabweichung zwischen Personen. Fehlt bei 100 %, weil der Punkt per Definition gilt. */
  sd?: number;
}

export type RepCurveId = "bench" | "general";

export interface RepCurve {
  id: RepCurveId;
  name: string;
  /** Aufsteigend nach Prozent sortiert, letzter Punkt ist 100 % = 1 Wiederholung (Definition). */
  anchors: readonly RepAnchor[];
}

/**
 * Stützpunkte für F1 aus S1 (Nuzzo et al. 2024), Tabellen aus dem Datenarchiv der Autoren.
 * Herkunft der Zahlen: docs/nuzzo-tabellen.md
 */
export const REP_CURVES: Record<RepCurveId, RepCurve> = {
  bench: {
    id: "bench",
    name: "Bankdrücken",
    anchors: [
      { percentOrm: 60, reps: 19.47, sd: 3.71 },
      { percentOrm: 65, reps: 16.67, sd: 3.18 },
      { percentOrm: 70, reps: 14.12, sd: 2.72 },
      { percentOrm: 75, reps: 11.52, sd: 2.33 },
      { percentOrm: 80, reps: 8.83, sd: 2.0 },
      { percentOrm: 85, reps: 6.24, sd: 1.71 },
      { percentOrm: 90, reps: 4.12, sd: 1.46 },
      { percentOrm: 95, reps: 2.61, sd: 1.25 },
      { percentOrm: 100, reps: 1 },
    ],
  },
  general: {
    id: "general",
    name: "Allgemein",
    anchors: [
      { percentOrm: 60, reps: 19.56, sd: 4.36 },
      { percentOrm: 65, reps: 17.13, sd: 3.8 },
      { percentOrm: 70, reps: 14.82, sd: 3.31 },
      { percentOrm: 75, reps: 12.38, sd: 2.88 },
      { percentOrm: 80, reps: 9.76, sd: 2.51 },
      { percentOrm: 85, reps: 7.16, sd: 2.18 },
      { percentOrm: 90, reps: 4.94, sd: 1.9 },
      { percentOrm: 95, reps: 3.28, sd: 1.66 },
      { percentOrm: 100, reps: 1 },
    ],
  },
};
