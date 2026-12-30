import type { NumericParams, ParamSet, PlanMode } from "../types";
import { opposing } from "./opposing";
import { progressiveOverload } from "./progressiveOverload";
import { steady } from "./steady";

/** Ohne Kenntnis der genauen Parameter. So behandelt die Oberfläche alle Modi gleich. */
export type AnyPlanMode = PlanMode<NumericParams>;
export type AnyParamSet = ParamSet<NumericParams>;

/** Prüft die Parameter mit dem Schema des Modus, bevor gerechnet wird. */
function register<P extends NumericParams>(mode: PlanMode<P>): AnyPlanMode {
  const parse = (params: NumericParams) => mode.paramsSchema.parse(params);
  return {
    ...mode,
    courseAt: (at, params) => mode.courseAt(at, parse(params)),
    intensityFor: (at, params, rng) => mode.intensityFor(at, parse(params), rng),
    explainCourse: (at, params) => mode.explainCourse(at, parse(params)),
  };
}

export const DEFAULT_MODE: AnyPlanMode = register(progressiveOverload);

export const PLAN_MODES: readonly AnyPlanMode[] = [
  DEFAULT_MODE,
  register(steady),
  register(opposing),
];

export function getPlanMode(id: string): AnyPlanMode {
  const mode = PLAN_MODES.find((candidate) => candidate.id === id);
  if (!mode) throw new Error(`Unbekannter Planmodus: ${id}`);
  return mode;
}
