import type { FormulaMeta } from "../types";

export const F10_META: FormulaMeta = {
  id: "F10",
  name: "Gleichmäßiger Übergang über die Wochen",
  description:
    "Verändert Intensität oder Volumen in gleich großen Schritten vom Anfangs- zum Endwert. Pläne, in denen sich beides planmäßig ändert, brachten im Mittel etwas mehr Kraftzuwachs als gleichbleibende. Beim Muskelaufbau zeigte sich kein Unterschied, wenn das Gesamtvolumen gleich war.",
  expression: "Wert(w) = Anfang + (Ende − Anfang) × w / (Wochen − 1), erste Woche w = 0. Bei Steigerung von Training zu Training zählen Trainings statt Wochen",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Mehr Kraft durch planmäßigen Wechsel", evidence: "belegt" },
    { aspect: "Gleich große Schritte und die Höhe der Werte", evidence: "annahme" },
  ],
  sourceIds: ["S11", "S12"],
  validity:
    "In S11 brachten häufiger wechselnde (wellenförmige) Pläne Trainierten mehr Kraft als gleichmäßig verlaufende wie dieser. Die Studien verglichen fertige Trainingspläne, nicht diese Formel.",
};

/** Formel F10, Annahme: gleich große Schritte. Bei nur einer Woche gilt der Anfangswert. */
export function linearCourse(start: number, end: number, week: number, weeks: number): number {
  return weeks <= 1 ? start : start + ((end - start) * week) / (weeks - 1);
}
