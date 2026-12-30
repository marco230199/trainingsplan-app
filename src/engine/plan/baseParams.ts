import { z } from "zod";
import type { ParamSet } from "../types";

/** Werte, die für den ganzen Plan gelten, egal welche Modi er nutzt. */
const schema = z.object({
  repsInReserve: z.number().min(0),
  startSets: z.number().positive(),
  referenceIntensity: z.number().positive(),
  minSets: z.number().int().min(1),
  yearlyOrmGain: z.number().gt(-1),
  ormFlatteningWeeks: z.number().positive(),
  restSeconds: z.number().min(0),
  maxSetsPerExercise: z.number().min(0),
  maxSetsPerMuscle: z.number().min(0),
  maxIntensityRise: z.number().min(0),
  maxVolumeRise: z.number().min(0),
  riseComparisonWeeks: z.number().int().min(1),
});

export type BaseParams = z.infer<typeof schema>;

export const BASE_PARAMS = {
  id: "base",
  name: "Für jeden Plan",
  paramsSchema: schema,
  defaults: {
    repsInReserve: 2, // F2
    startSets: 3, // F4
    referenceIntensity: 0.75, // F4
    minSets: 3, // F7
    yearlyOrmGain: 0.1, // F3: g
    ormFlatteningWeeks: 6.5, // F3: tau
    restSeconds: 180, // F7
    maxSetsPerExercise: 6, // F8
    maxSetsPerMuscle: 11, // F8
    maxIntensityRise: 0.1, // F8, Annahme
    maxVolumeRise: 0.2, // F8, Annahme
    riseComparisonWeeks: 2, // F8, Annahme
  },
  paramFields: [
    {
      key: "repsInReserve",
      label: "Reserve pro Satz (RIR)",
      explanation: "So viele Wiederholungen wären am Satzende noch möglich.",
      formulaId: "F2",
      unit: "Wdh.",
      isPercent: false,
    },
    {
      key: "yearlyOrmGain",
      label: "ORM-Zuwachs im ersten Jahr (g)",
      explanation:
        "Die Studie nennt rund 7,5 bis 12,5 % für Powerlifter. Pro Übung lässt sich ein eigener Wert setzen.",
      formulaId: "F3",
      unit: "%",
      isPercent: true,
    },
    {
      key: "ormFlatteningWeeks",
      label: "Abflachung der ORM-Prognose (tau)",
      explanation:
        "Kleinere Werte verlegen mehr vom Zuwachs in die ersten Wochen. 6,5 ergibt 20 % nach zehn Jahren.",
      formulaId: "F3",
      unit: "Wochen",
      isPercent: false,
    },
    {
      key: "startSets",
      label: "Sätze für das Startvolumen",
      explanation: "Mit so vielen Sätzen wird das Volumen der ersten Woche berechnet.",
      formulaId: "F4",
      unit: "Sätze",
      isPercent: false,
    },
    {
      key: "referenceIntensity",
      label: "Referenzintensität für das Startvolumen",
      explanation: "Nur für die Berechnung des Startvolumens, nicht für die Auslosung.",
      formulaId: "F4",
      unit: "%",
      isPercent: true,
    },
    {
      key: "minSets",
      label: "Mindestzahl an Sätzen",
      explanation: "So viele Sätze werden mindestens geplant, solange genug Wiederholungen da sind.",
      formulaId: "F7",
      unit: "Sätze",
      isPercent: false,
    },
    {
      key: "restSeconds",
      label: "Pause zwischen den Sätzen",
      explanation:
        "Beim Bankdrücken waren mit 3 oder 5 Minuten Pause mehr Wiederholungen möglich als mit 1 Minute.",
      formulaId: "F7",
      unit: "s",
      isPercent: false,
    },
    {
      key: "maxSetsPerExercise",
      label: "Hinweis ab mehr als … Sätzen pro Übung",
      explanation: "Nur ein Hinweis, der Plan bleibt unverändert. Der Wert ist eine Annahme.",
      formulaId: "F8",
      unit: "Sätze",
      isPercent: false,
    },
    {
      key: "maxSetsPerMuscle",
      label: "Hinweis ab mehr als … Sätzen pro Muskelgruppe",
      explanation:
        "Gilt pro Training, indirekte Sätze zählen halb. Aus einem Preprint ohne Peer-Review abgeleitet.",
      formulaId: "F8",
      unit: "Sätze",
      isPercent: false,
    },
    {
      key: "maxIntensityRise",
      label: "Hinweis bei Intensitätsanstieg über …",
      explanation:
        "Vergleicht jede Woche mit den Wochen davor, in Prozentpunkten. Annahme.",
      formulaId: "F8",
      unit: "%",
      isPercent: true,
    },
    {
      key: "maxVolumeRise",
      label: "Hinweis bei Volumenanstieg über …",
      explanation: "Wie oben, in Prozentpunkten des Startvolumens. Annahme.",
      formulaId: "F8",
      unit: "%",
      isPercent: true,
    },
    {
      key: "riseComparisonWeeks",
      label: "Anstieg vergleichen mit den letzten …",
      explanation:
        "Es zählt die höchste dieser Wochen. Mit 2 löst die Rückkehr nach einer leichten Woche keinen Hinweis aus. Annahme.",
      formulaId: "F8",
      unit: "Wo.",
      isPercent: false,
    },
  ],
} satisfies ParamSet<BaseParams>;
