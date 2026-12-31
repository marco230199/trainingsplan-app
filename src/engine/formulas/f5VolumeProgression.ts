import type { FormulaMeta } from "../types";

export const F5_META: FormulaMeta = {
  id: "F5",
  name: "Volumensteigerung",
  description:
    "Erhöht das Volumen jede Woche um einen festen Prozentsatz, verteilt auf die Trainings der Woche. Mehr Wochensätze gehen im Mittel mit mehr Muskelaufbau einher, der Zusatznutzen nimmt aber ab. Eine Studie, die genau 2,5 % pro Woche begründet, ist nicht bekannt.",
  expression: "V(w) = V0 × Anfangswert × (1 + Rate)^w, w = Wochen seit Beginn des Abschnitts. Bei zwei Trainings pro Woche zählt jedes 0,5",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Prinzip der Steigerung", evidence: "belegt" },
    { aspect: "Höhe der wöchentlichen Rate", evidence: "annahme" },
  ],
  sourceIds: ["S5", "S6"],
  validity:
    "S5 verglich über acht Wochen Steigerung per Last mit Steigerung per Wiederholungen, nur am Unterkörper. S6 zählt Sätze pro Woche, nicht Kilogramm.",
};

/** Formel F5, Quellen S5 und S6, Rate als Annahme: Anteil(w) = Anfangswert * (1 + rate)^w */
export function volumeShareAt(startShare: number, weeklyRate: number, week: number): number {
  return startShare * (1 + weeklyRate) ** week;
}
