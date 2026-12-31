import { z } from "zod";
import { formatNumber, formatPercent } from "../format";
import { volumeShareAt } from "../formulas/f5VolumeProgression";
import { drawIntensity } from "../formulas/f6DrawIntensity";
import type { PlanMode } from "../types";
import { explainWeeklyRate, START_VOLUME_FIELD, WEEKLY_RATE_FIELD } from "./sharedFields";

/** Anteile statt Prozent: 0,75 = 75 %. Geprüft wird nur auf Unsinn, nicht auf Ungewöhnliches. */
const schema = z
  .object({
    startVolumeShare: z.number().positive(),
    weeklyVolumeRate: z.number().gt(-1),
    intensityMin: z.number().positive(),
    intensityMax: z.number().positive(),
    intensityStep: z.number().positive(),
  })
  .refine((params) => params.intensityMin <= params.intensityMax, {
    message: "Die kleinste Intensität darf nicht über der größten liegen.",
    path: ["intensityMin"],
  });

/** Steigert jede Woche das Volumen und lost die Intensität pro Übung und Training aus. */
export const progressiveOverload: PlanMode<z.infer<typeof schema>> = {
  id: "progressive-overload",
  name: "Progressive Overload",
  description:
    "Das Volumen steigt jede Woche. Die Intensität wird für jede Übung in jedem Training neu ausgelost.",
  usesRandomness: true,
  hasTarget: false,
  paramsSchema: schema,
  defaults: {
    startVolumeShare: 1,
    weeklyVolumeRate: 0.025, // F5
    intensityMin: 0.7, // F6
    intensityMax: 0.8, // F6
    intensityStep: 0.025, // F6
  },
  paramFields: [
    {
      key: "intensityMin",
      label: "Kleinste Intensität",
      explanation: "Untere Grenze der Auslosung, in Prozent des ORM.",
      formulaId: "F6",
      unit: "%",
      isPercent: true,
    },
    {
      key: "intensityMax",
      label: "Größte Intensität",
      explanation:
        "Obere Grenze der Auslosung. Je höher, desto mehr Sätze braucht das gleiche Volumen.",
      formulaId: "F6",
      unit: "%",
      isPercent: true,
    },
    {
      key: "intensityStep",
      label: "Raster der Intensität",
      explanation: "Abstand zwischen zwei möglichen Intensitäten, in Prozentpunkten.",
      formulaId: "F6",
      unit: "%",
      isPercent: true,
    },
    START_VOLUME_FIELD,
    WEEKLY_RATE_FIELD,
  ],
  courseAt: ({ week }, params) => ({
    intensityMin: params.intensityMin,
    intensityMax: params.intensityMax,
    volumeShare: volumeShareAt(params.startVolumeShare, params.weeklyVolumeRate, week),
  }),
  intensityFor: (_at, params, rng) =>
    drawIntensity(
      { min: params.intensityMin, max: params.intensityMax, step: params.intensityStep },
      rng,
    ),
  explainCourse: (at, params) => ({
    intensity: {
      formulaIds: ["F6"],
      steps: [
        `Ausgelost aus ${formatPercent(params.intensityMin)} bis ${formatPercent(params.intensityMax)} in Schritten von ${formatNumber(params.intensityStep * 100)} Prozentpunkten`,
      ],
    },
    volume: explainWeeklyRate(at, params),
  }),
};
