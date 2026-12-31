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
  explanation: "Annahme: Eine Studie, die genau 2,5 % pro Woche begründet, ist nicht bekannt. Sie verteilt sich auf die Trainings der Woche.",
  formulaId: "F5",
  unit: "%",
  isPercent: true,
};

/** „Woche 3“ oder, wenn sich die Werte mit jedem Training ändern, „Training 5“. Beides ab 1 gezählt. */
export function describePlace({ week, weeks, perWeek }: BlockWeek): string {
  return perWeek === undefined
    ? `Woche ${week + 1} von ${weeks}`
    : `Training ${formatNumber(week * perWeek + 1, 1)} von ${formatNumber(weeks * perWeek)}`;
}

export function explainWeeklyRate(
  at: BlockWeek,
  params: { startVolumeShare: number; weeklyVolumeRate: number },
): Explanation {
  const { week } = at;
  const share = volumeShareAt(params.startVolumeShare, params.weeklyVolumeRate, week);
  return {
    formulaIds: ["F5"],
    steps: [
      `${describePlace(at)} des Abschnitts: ${formatPercent(params.startVolumeShare)} × (1 + ${formatNumber(params.weeklyVolumeRate, 4)})^${formatNumber(week, 3)} = ${formatPercent(share, 2)} des Startvolumens`,
    ],
  };
}
