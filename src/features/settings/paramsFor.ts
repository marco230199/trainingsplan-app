import type { SettingsRecord } from "../../data/schema";
import type { AnyParamSet } from "../../engine/modes";
import type { NumericParams } from "../../engine/types";

/** Standardwerte eines Modus oder für jeden Plan, mit den Änderungen des Nutzers. */
export function paramsFor(set: AnyParamSet, settings: SettingsRecord): NumericParams {
  return { ...set.defaults, ...settings.paramOverrides[set.id] };
}
