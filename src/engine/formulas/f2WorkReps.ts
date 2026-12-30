import { floorTolerant } from "../numeric";
import type { FormulaMeta } from "../types";

export const F2_META: FormulaMeta = {
  id: "F2",
  name: "Arbeitswiederholungen pro Satz",
  description:
    "Zieht von den möglichen Wiederholungen die Reserve (RIR) ab. Muskelaufbau nimmt eher zu, je näher Sätze am Muskelversagen enden. Mit 1 bis 2 Wiederholungen Reserve war der Zuwachs am Quadrizeps über acht Wochen ähnlich wie beim Training bis zum Versagen.",
  expression: "Arbeitswiederholungen = max(1, abgerundet(mögliche Wiederholungen − RIR))",
  evidence: "abgeleitet",
  sourceIds: ["S2", "S3"],
  validity:
    "Die Reserve wurde in S2 geschätzt, der genaue Zusammenhang ist laut den Autoren unklar. S3 untersuchte 18 trainierte Personen an Beinpresse und Beinstrecker.",
};

/** Formel F2, Quellen S2 und S3. Mindestens eine Wiederholung. */
export function workReps(possibleReps: number, repsInReserve: number): number {
  return Math.max(1, floorTolerant(possibleReps - repsInReserve));
}
