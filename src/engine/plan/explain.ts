import { formatKg, formatNumber, formatPercent, formatSigned } from "../format";
import { modeOfBlock } from "../modes/blockMode";
import type { ExplainedValue, Explanation, PlanInput, PlannedExercise, PlannedSession } from "../types";
import type { BaseParams } from "./baseParams";
import { blocksOf, locateWeek, timesPerWeek, volumeAt } from "./course";

/** Zeigt zu jedem Wert die Formel mit den tatsächlich eingesetzten Zahlen. */
export function explain(
  planned: PlannedExercise,
  { week, dayId }: Pick<PlannedSession, "week" | "dayId">,
  input: PlanInput,
  params: BaseParams,
): Record<ExplainedValue, Explanation> {
  const entry = input.exercises.find(({ exercise }) => exercise.id === planned.exerciseId);
  if (!entry) throw new Error(`Übung ${planned.exerciseId} fehlt in den Eingaben des Plans`);
  const { bodyweightKg } = input;
  const blocks = blocksOf(entry, input);
  // Ältere Pläne ändern ihre Werte nur wochenweise, dann ist der Stand einfach die Woche.
  const { position, progress } = planned.point ?? { position: week, progress: week };
  const perWeek = planned.point ? timesPerWeek(input, entry.exercise.id) : undefined;
  const { block, at } = locateWeek(blocks, position, perWeek);
  const intensityCourse = modeOfBlock(block).explainCourse(at).intensity;
  const volume = volumeAt(blocks, { position, progress }, perWeek);
  const volumeCourse = modeOfBlock(volume.located.block).explainCourse(volume.located.at).volume;
  const volumeShare = volume.share;
  const hasTargetDate = block.targetDate !== undefined;
  const t = formatNumber(progress, 3);
  const shift = input.days.find((day) => day.id === dayId)?.shift;
  const weekVolumeKg = planned.startVolumeKg * volumeShare;
  const gain = entry.yearlyOrmGain ?? params.yearlyOrmGain;
  const tau = formatNumber(params.ormFlatteningWeeks);
  const targetLoad = planned.drawnIntensity * planned.ormKg;
  const bodyLoad = entry.exercise.bodyweightFactor * bodyweightKg;
  const totalReps = planned.repsPerSet.reduce((sum, reps) => sum + reps, 0);
  const sets = planned.repsPerSet.length;

  const startVolumeStep =
    entry.startVolume.kind === "manual"
      ? `V0 = ${formatKg(planned.startVolumeKg)}, von dir eingegeben`
      : `V0 = ${formatKg(planned.startVolumeKg)} aus ${formatNumber(params.startSets)} Sätzen bei ${formatPercent(params.referenceIntensity)} von ${formatKg(planned.startOrmKg)}`;

  return {
    orm: {
      formulaIds: perWeek === undefined ? ["F3"] : ["F3", "F12"],
      steps: [
        perWeek === undefined
          ? `Planwoche ${week + 1}, also t = ${week}`
          : `Absolvierte Trainings dieser Übung davor: ${formatNumber(progress * perWeek, 1)}. Geplant pro Woche: ${perWeek}. Also t = ${t} Wochen`,
        `${formatKg(planned.startOrmKg)} × (1 + ${formatNumber(gain, 4)} × ln(1 + ${t}/${tau}) / ln(1 + 52/${tau})) = ${formatKg(planned.ormKg)}`,
      ],
    },
    targetVolume: {
      formulaIds: [
        ...volumeCourse.formulaIds,
        ...(perWeek === undefined ? [] : ["F12"]),
        ...(shift ? ["F11"] : []),
        ...(entry.startVolume.kind === "manual" ? [] : ["F4"]),
      ],
      steps: [
        startVolumeStep,
        ...(volume.isHeld
          ? [
              "Es sind Trainings ausgefallen. Steigendes Volumen wächst nur mit absolvierten Trainings und ist deshalb noch nicht so weit wie der Plan.",
            ]
          : []),
        ...volumeCourse.steps,
        `${formatKg(planned.startVolumeKg)} × ${formatPercent(volumeShare, 2)} = ${formatKg(weekVolumeKg)}`,
        ...(shift
          ? [
              `An diesem Tag ${formatSigned(shift.volume)} %: ${formatKg(weekVolumeKg)} × ${formatNumber(1 + shift.volume, 4)} = ${formatKg(planned.targetVolumeKg)}`,
            ]
          : []),
        `Geplant sind ${totalReps} Wiederholungen × ${formatKg(planned.loadKg)} = ${formatKg(planned.plannedVolumeKg)}`,
      ],
    },
    actualIntensity: {
      formulaIds: [
        "F7",
        ...intensityCourse.formulaIds,
        ...(hasTargetDate ? ["F13"] : []),
        ...(shift ? ["F11"] : []),
      ],
      steps: [
        ...intensityCourse.steps,
        ...(hasTargetDate
          ? ["Der Abschnitt hat ein Zieldatum. Fallen Trainings aus, werden die Schritte größer."]
          : []),
        ...(shift ? [`An diesem Tag ${formatSigned(shift.intensity)} Prozentpunkte`] : []),
        `Vorgabe für dieses Training: ${formatPercent(planned.drawnIntensity, 2)}`,
        `Nach dem Runden: ${formatKg(planned.loadKg)} / ${formatKg(planned.ormKg)} = ${formatPercent(planned.actualIntensity, 2)}`,
      ],
    },
    load: {
      formulaIds: ["F7"],
      steps: [
        `${formatPercent(planned.drawnIntensity, 2)} × ${formatKg(planned.ormKg)} = ${formatKg(targetLoad)}`,
        ...(bodyLoad > 0
          ? [
              `Davon trägt das Körpergewicht ${formatKg(bodyLoad)}, bleiben ${formatKg(targetLoad - bodyLoad)}`,
              `Zusatzgewicht in Schritten von ${formatKg(entry.exercise.weightStepKg)}: ${formatKg(planned.externalLoadKg)}`,
            ]
          : [
              `Gerundet auf Schritte von ${formatKg(entry.exercise.weightStepKg)}: ${formatKg(planned.loadKg)}`,
            ]),
      ],
    },
    possibleReps: {
      formulaIds: ["F1"],
      steps: [
        `Bei ${formatPercent(planned.actualIntensity, 2)} sind im Mittel ${formatNumber(planned.possibleReps)} Wiederholungen bis zum Versagen möglich`,
      ],
    },
    workReps: {
      formulaIds: ["F2", "F1"],
      steps: [
        `Mögliche Wiederholungen: ${formatNumber(planned.possibleReps)}`,
        `Abgerundet(${formatNumber(planned.possibleReps)} − ${formatNumber(params.repsInReserve)}), mindestens 1 = ${planned.workReps}`,
      ],
    },
    sets: {
      formulaIds: ["F7", "F2"],
      steps: [
        `${formatKg(planned.targetVolumeKg)} / ${formatKg(planned.loadKg)} ergibt gerundet ${totalReps} Wiederholungen`,
        `Höchstens ${planned.workReps} pro Satz, mindestens ${params.minSets} Sätze: ${sets} Sätze`,
        `Verteilt: ${planned.repsPerSet.join(", ")}`,
      ],
    },
  };
}
