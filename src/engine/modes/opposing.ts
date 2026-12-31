import { z } from "zod";
import { formatPercent } from "../format";
import { linearCourse } from "../formulas/f10LinearCourse";
import { cleanFloat } from "../numeric";
import type { BlockWeek, Explanation, PlanMode } from "../types";
import { describePlace } from "./sharedFields";

const schema = z.object({
  intensityStart: z.number().positive(),
  intensityEnd: z.number().positive(),
  volumeStart: z.number().positive(),
  volumeEnd: z.number().positive(),
});

type OpposingParams = z.infer<typeof schema>;

/** Zählt Trainings, wenn sich die Werte mit jedem Training ändern, sonst Wochen. */
const courseBetween = (start: number, end: number, { week, weeks, perWeek = 1 }: BlockWeek) =>
  cleanFloat(linearCourse(start, end, week * perWeek, weeks * perWeek));

const intensityAt = (at: BlockWeek, params: OpposingParams) =>
  courseBetween(params.intensityStart, params.intensityEnd, at);

const volumeAt = (at: BlockWeek, params: OpposingParams) =>
  courseBetween(params.volumeStart, params.volumeEnd, at);

/** Intensität und Volumen laufen gegeneinander. Umgekehrte Werte ergeben den umgekehrten Verlauf. */
export const opposing: PlanMode<OpposingParams> = {
  id: "opposing",
  name: "Gegenläufig",
  description:
    "Die Intensität steigt, während das Volumen sinkt: erst leichter mit vielen Wiederholungen, dann schwerer mit wenigen. Tauschst du Anfang und Ende, läuft es umgekehrt.",
  usesRandomness: false,
  hasTarget: true,
  paramsSchema: schema,
  // Annahmen. S11 und S12 stützen den planmäßigen Wechsel, nicht diese Zahlen.
  defaults: { intensityStart: 0.65, intensityEnd: 0.85, volumeStart: 1, volumeEnd: 0.7 },
  paramFields: [
    {
      key: "intensityStart",
      label: "Intensität am Anfang",
      explanation: "Beim ersten Training des Abschnitts, in Prozent des ORM. Annahme.",
      formulaId: "F10",
      unit: "%",
      isPercent: true,
    },
    {
      key: "intensityEnd",
      label: "Intensität am Ende",
      explanation: "Beim letzten Training des Abschnitts. Annahme.",
      formulaId: "F10",
      unit: "%",
      isPercent: true,
    },
    {
      key: "volumeStart",
      label: "Volumen am Anfang",
      explanation: "In Prozent des Startvolumens. Annahme.",
      formulaId: "F10",
      unit: "%",
      isPercent: true,
    },
    {
      key: "volumeEnd",
      label: "Volumen am Ende",
      explanation: "Beim letzten Training des Abschnitts, in Prozent des Startvolumens. Annahme.",
      formulaId: "F10",
      unit: "%",
      isPercent: true,
    },
  ],
  courseAt: (at, params) => ({
    intensityMin: intensityAt(at, params),
    intensityMax: intensityAt(at, params),
    volumeShare: volumeAt(at, params),
  }),
  intensityFor: intensityAt,
  explainCourse: (at, params) => ({
    intensity: explainStep(at, params.intensityStart, params.intensityEnd, intensityAt(at, params)),
    volume: explainStep(at, params.volumeStart, params.volumeEnd, volumeAt(at, params)),
  }),
};

function explainStep(at: BlockWeek, start: number, end: number, result: number): Explanation {
  return {
    formulaIds: ["F10"],
    steps: [
      `${describePlace(at)} des Abschnitts, von ${formatPercent(start)} bis ${formatPercent(end)}: ${formatPercent(result, 2)}`,
    ],
  };
}
