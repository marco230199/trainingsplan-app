import { cleanFloat } from "../numeric";
import type { DayShift, FormulaMeta } from "../types";

export const F11_META: FormulaMeta = {
  id: "F11",
  name: "Schwere und leichte Tage",
  description:
    "Verschiebt Intensität und Volumen an einzelnen Tagen gegenüber dem Wochenwert. Trainierte wurden mit täglich oder wöchentlich wechselnder Belastung im Mittel stärker als mit gleichmäßig verlaufender. Beim Muskelaufbau zeigte sich kein Unterschied, wenn das Gesamtvolumen gleich war.",
  expression:
    "Intensität am Tag = Wochenwert + Abweichung in Prozentpunkten, Volumen am Tag = Wochenwert × (1 + Abweichung)",
  evidence: "annahme",
  evidenceParts: [
    { aspect: "Mehr Kraft durch häufigen Wechsel bei Trainierten", evidence: "belegt" },
    { aspect: "Höhe der Abweichungen und die Vorlagen", evidence: "annahme" },
  ],
  sourceIds: ["S11", "S12"],
  validity:
    "Bei Untrainierten fand S11 keinen Unterschied. Die Studien fassen tägliche und wöchentliche Wechsel zusammen und verglichen fertige Trainingspläne, nicht diese Formel.",
};

/** Formel F11, Annahme: Prozentpunkte des ORM werden addiert. */
export function shiftedIntensity(weekIntensity: number, shift: DayShift | undefined): number {
  return shift ? cleanFloat(weekIntensity + shift.intensity) : weekIntensity;
}

/** Formel F11, Annahme: Das Volumen ändert sich im Verhältnis zum Wochenwert. */
export function shiftedVolume(weekVolumeKg: number, shift: DayShift | undefined): number {
  return shift ? weekVolumeKg * (1 + shift.volume) : weekVolumeKg;
}
