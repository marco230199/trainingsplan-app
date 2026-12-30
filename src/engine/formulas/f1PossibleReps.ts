import type { FormulaMeta } from "../types";
import { REP_CURVES, type RepAnchor, type RepCurveId } from "./repCurves";

export const F1_META: FormulaMeta = {
  id: "F1",
  name: "Mögliche Wiederholungen bei gegebener Intensität",
  description:
    "Schätzt, wie viele Wiederholungen bei einem bestimmten Anteil des ORM bis zum Muskelversagen möglich sind. Zwischen den Stützpunkten aus der Studie wird rechnerisch verbunden. Menschen unterscheiden sich dabei deutlich: Bei 80 % beträgt die Standardabweichung etwa 2,5 Wiederholungen, beim Bankdrücken etwa 2,0.",
  expression: "ln(Wdh(p)) = ln(r1) + (p − p1) × (ln(r2) − ln(r1)) / (p2 − p1)",
  evidence: "abgeleitet",
  evidenceParts: [
    { aspect: "Stützpunkte", evidence: "belegt" },
    { aspect: "Werte zwischen und außerhalb der Stützpunkte", evidence: "abgeleitet" },
  ],
  sourceIds: ["S1"],
  validity:
    "Gilt für Durchschnittswerte eines frischen ersten Satzes. Die Autoren empfehlen die allgemeine Tabelle für die meisten Übungen außer Bankdrücken und Beinpresse, weisen aber darauf hin, dass für andere Übungen Daten fehlen.",
};

/** Formel F1, Quelle S1. intensity als Anteil: 0,75 = 75 % des ORM. */
export function possibleReps(curveId: RepCurveId, intensity: number): number {
  const percent = intensity * 100;
  const [p1, p2] = findSegment(curveId, (upper) => percent <= upper.percentOrm);

  // ln(reps(p)) = ln(r1) + (p - p1) * (ln(r2) - ln(r1)) / (p2 - p1)
  const slope = (Math.log(p2.reps) - Math.log(p1.reps)) / (p2.percentOrm - p1.percentOrm);
  return Math.exp(Math.log(p1.reps) + (percent - p1.percentOrm) * slope);
}

/** Umkehrung von F1 (gebraucht für F9): Bei welchem Anteil des ORM sind so viele Wiederholungen möglich? */
export function intensityForReps(curveId: RepCurveId, reps: number): number {
  const [p1, p2] = findSegment(curveId, (upper) => reps >= upper.reps);
  const slope = (Math.log(p2.reps) - Math.log(p1.reps)) / (p2.percentOrm - p1.percentOrm);
  return (p1.percentOrm + (Math.log(reps) - Math.log(p1.reps)) / slope) / 100;
}

/**
 * Sucht die zwei Stützpunkte, zwischen denen gerechnet wird.
 * Unterhalb des ersten Punkts gilt der erste Abschnitt weiter, oberhalb des letzten der letzte.
 */
function findSegment(
  curveId: RepCurveId,
  isBelow: (upper: RepAnchor) => boolean,
): [RepAnchor, RepAnchor] {
  const { anchors } = REP_CURVES[curveId];
  const found = anchors.findIndex((anchor, index) => index > 0 && isBelow(anchor));
  const upperIndex = found === -1 ? anchors.length - 1 : found;
  const lower = anchors[upperIndex - 1];
  const upper = anchors[upperIndex];
  if (!lower || !upper) throw new Error(`Kurve ${curveId} braucht mindestens zwei Stützpunkte`);
  return [lower, upper];
}
