import type { AnyParamSet } from "../../engine/modes";

export interface ParamProblem {
  key: string;
  message: string;
}

/** Prüft auf Unsinn, nicht auf ungewöhnliche Trainingswerte. */
export function checkParams(
  set: AnyParamSet,
  params: Record<string, number | null>,
): ParamProblem[] {
  const result = set.paramsSchema.safeParse(params);
  if (result.success) return [];
  return result.error.issues.map((issue) => {
    const key = String(issue.path[0] ?? "");
    const label = set.paramFields.find((field) => field.key === key)?.label ?? key;
    const message =
      issue.code === "custom" ? issue.message : `„${label}“ braucht einen gültigen Wert.`;
    return { key, message };
  });
}
