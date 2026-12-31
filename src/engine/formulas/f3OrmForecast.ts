import type { FormulaMeta, OrmModel } from "../types";

export const F3_META: FormulaMeta = {
  id: "F3",
  name: "ORM-Prognose",
  description:
    "Schätzt, wie dein ORM über die Wochen steigt: anfangs schneller, später langsamer. Die Daten stammen aus Powerlifting-Wettkämpfen, nicht aus deinem Training. Die Studie nennt etwa 7,5 bis 12,5 % Zuwachs im ersten Jahr der Wettkampfteilnahme und bis zu etwa 20 % nach zehn Jahren.",
  expression: "ORM(t) = ORM0 × (1 + g × ln(1 + t/tau) / ln(1 + 52/tau)), t in Wochen. In Plänen mit Steigerung von Training zu Training kommt t aus F12.",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Verlauf der Kurve", evidence: "abgeleitet" },
    {
      aspect: "Übertragung auf Einzelübungen und auf Personen ohne Powerlifting",
      evidence: "annahme",
    },
  ],
  sourceIds: ["S4"],
  validity:
    "Gilt für Personen, die an Powerlifting-Wettkämpfen teilnehmen. Für andere Übungen und Trainierende ist die Prognose eine Annahme.",
};

const WEEKS_PER_YEAR = 52;

export interface OrmForecastParams {
  /** g: Zuwachs nach 52 Wochen als Anteil, 0,10 = 10 %. */
  yearlyGain: number;
  /** tau: bestimmt, wie schnell der Zuwachs abflacht, in Wochen. */
  flatteningWeeks: number;
}

/** Formel F3, Quelle S4: orm(t) = orm0 * (1 + g * ln(1 + t/tau) / ln(1 + 52/tau)) */
export function createForecastOrmModel({
  yearlyGain,
  flatteningWeeks,
}: OrmForecastParams): OrmModel {
  return {
    predict(startOrm, week) {
      const progress =
        Math.log(1 + week / flatteningWeeks) / Math.log(1 + WEEKS_PER_YEAR / flatteningWeeks);
      return startOrm * (1 + yearlyGain * progress);
    },
  };
}
