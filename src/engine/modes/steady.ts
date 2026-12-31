import { z } from "zod";
import { formatPercent } from "../format";
import { volumeShareAt } from "../formulas/f5VolumeProgression";
import type { PlanMode } from "../types";
import { explainWeeklyRate, START_VOLUME_FIELD, WEEKLY_RATE_FIELD } from "./sharedFields";

const schema = z.object({
  intensity: z.number().positive(),
  startVolumeShare: z.number().positive(),
  weeklyVolumeRate: z.number().gt(-1),
});

/** Gleiche Intensität in allen Wochen, das Volumen steigt leicht. */
export const steady: PlanMode<z.infer<typeof schema>> = {
  id: "steady",
  name: "Gleichmäßig",
  description:
    "Die Intensität bleibt gleich, das Volumen steigt jede Woche leicht. Das Gewicht wächst mit der ORM-Prognose mit.",
  usesRandomness: false,
  hasTarget: false,
  paramsSchema: schema,
  defaults: {
    intensity: 0.75, // Mitte des Bereichs aus F6
    startVolumeShare: 1,
    weeklyVolumeRate: 0.025, // F5
  },
  paramFields: [
    {
      key: "intensity",
      label: "Intensität",
      explanation: "Gilt in jeder Woche, in Prozent des ORM.",
      formulaId: "F7",
      unit: "%",
      isPercent: true,
    },
    START_VOLUME_FIELD,
    WEEKLY_RATE_FIELD,
  ],
  courseAt: ({ week }, params) => ({
    intensityMin: params.intensity,
    intensityMax: params.intensity,
    volumeShare: volumeShareAt(params.startVolumeShare, params.weeklyVolumeRate, week),
  }),
  intensityFor: (_at, params) => params.intensity,
  explainCourse: (at, params) => ({
    intensity: {
      formulaIds: [],
      steps: [`Fest vorgegeben: ${formatPercent(params.intensity)} in jeder Woche des Abschnitts`],
    },
    volume: explainWeeklyRate(at, params),
  }),
};
