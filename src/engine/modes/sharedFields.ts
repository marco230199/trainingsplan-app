import { formatNumber, formatPercent } from "../format";
import type { BlockWeek, Explanation, ParamField } from "../types";
import { volumeShareAt } from "../formulas/f5VolumeProgression";

/** Felder und Rechenwege, die mehrere Modi gemeinsam haben. */
export const START_VOLUME_FIELD: ParamField<"startVolumeShare"> = {
  key: "startVolumeShare",
  label: "Volumen am Anfang",
  explanation: "In Prozent des Startvolumens. 100 % ist das Volumen, mit dem der Plan rechnet.",
  formulaId: "F5",
  unit: "%",
  isPercent: true,
};

export const WEEKLY_RATE_FIELD: ParamField<"weeklyVolumeRate"> = {
  key: "weeklyVolumeRate",
  label: "Steigerung pro Woche",
  explanation: "Annahme: Eine Studie, die genau 2,5 % pro Woche begründet, ist nicht bekannt.",
  formulaId: "F5",
  unit: "%",
  isPercent: true,
};

export function explainWeeklyRate(
  { week }: BlockWeek,
  params: { startVolumeShare: number; weeklyVolumeRate: number },
): Explanation {
  const share = volumeShareAt(params.startVolumeShare, params.weeklyVolumeRate, week);
  return {
    formulaIds: ["F5"],
    steps: [
      `Woche ${week + 1} des Abschnitts: ${formatPercent(params.startVolumeShare)} × (1 + ${formatNumber(params.weeklyVolumeRate, 4)})^${week} = ${formatPercent(share, 2)} des Startvolumens`,
    ],
  };
}
