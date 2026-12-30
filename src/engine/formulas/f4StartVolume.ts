import type { FormulaMeta } from "../types";
import { possibleReps } from "./f1PossibleReps";
import { workReps } from "./f2WorkReps";
import type { RepCurveId } from "./repCurves";

export const F4_META: FormulaMeta = {
  id: "F4",
  name: "Startvolumen pro Übung und Training",
  description:
    "Berechnet das Volumen für die erste Woche aus einer üblichen Zahl von Sätzen bei mittlerer Intensität. Du kannst stattdessen einen eigenen Wert eingeben.",
  expression: "V0 = Startsätze × Arbeitswiederholungen × Referenzintensität × ORM0",
  evidence: "annahme",
  sourceIds: [],
  validity:
    "Orientiert sich an der Vorgabe von 3 bis 4 Sätzen. Keine Studie legt genau diesen Startwert fest.",
};

export interface StartVolumeInput {
  curveId: RepCurveId;
  startOrmKg: number;
  startSets: number;
  referenceIntensity: number;
  repsInReserve: number;
}

/** Formel F4, Annahme: V0 = startSets * workReps(refIntensity) * refIntensity * orm0 */
export function startVolume(input: StartVolumeInput): number {
  const reps = workReps(possibleReps(input.curveId, input.referenceIntensity), input.repsInReserve);
  return input.startSets * reps * input.referenceIntensity * input.startOrmKg;
}
