import type { ReactNode } from "react";
import { formatDate, WEEKDAYS, weekdayOf } from "../../data/dates";
import { findDay } from "../../data/planDays";
import { sortSessions, type PlanSession } from "../../data/progress";
import {
  latestRevision,
  type ExerciseRecord,
  type PlanRecord,
  type PlanRevision,
} from "../../data/schema";
import { formatKg, formatNumber, formatPercent, formatSigned } from "../../engine/format";
import { modeOfBlock } from "../../engine/modes/blockMode";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { locateWeek } from "../../engine/plan/course";
import { explain } from "../../engine/plan/explain";
import type { PlannedExercise } from "../../engine/types";
import { Notice } from "../../ui/layout";
import { InfoButton } from "../sources/InfoButton";
import { hintText } from "./hintText";

/** Geplantes Training mit der Fassung des Plans, aus der es stammt. */
export type SessionView = PlanSession;

interface PlanWeeksProps {
  plan: Pick<PlanRecord, "weeks" | "revisions">;
  sessions: SessionView[];
  exercises: ExerciseRecord[];
  /** Diese Woche ist zu Beginn aufgeklappt. */
  openWeek?: number;
  /** Zusatz unter dem Datum, z. B. ein Knopf zum Starten. */
  renderStatus?: (session: SessionView) => ReactNode;
}

/** Alle Wochen eines Plans. Vorschau und gespeicherter Plan nutzen dieselbe Ansicht. */
export function PlanWeeks({
  plan,
  sessions,
  exercises,
  openWeek = 0,
  renderStatus,
}: PlanWeeksProps) {
  // Nach dem Kürzen eines Plans können absolvierte Trainings hinter dem neuen Ende liegen.
  const weekCount = sessions.reduce((max, session) => Math.max(max, session.week + 1), plan.weeks);
  const weeks = Array.from({ length: weekCount }, (_, week) => ({
    week,
    sessions: sortSessions(plan, sessions).filter((session) => session.week === week),
  }));
  return weeks.map(({ week, sessions: weekSessions }) => {
    const sets = weekSessions
      .flatMap((session) => session.exercises)
      .reduce((sum, planned) => sum + planned.repsPerSet.length, 0);
    const modeName = modeNameOf(plan, week);
    const hints = weekSessions.reduce((sum, session) => sum + countHints(session), 0);
    return (
      <details
        key={week}
        open={week === openWeek}
        className="mb-3 rounded-xl border border-line bg-surface px-4"
      >
        <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Woche {week + 1}
            {modeName !== null && (
              <span className="block text-sm font-normal text-muted">{modeName}</span>
            )}
          </h2>
          <span className="text-right text-sm text-muted">
            {sets} Sätze
            {hints > 0 && (
              <span className="block text-notice">
                {hints} {hints === 1 ? "Hinweis" : "Hinweise"}
              </span>
            )}
          </span>
        </summary>
        {weekSessions.length === 0 && (
          <p className="border-t border-line py-3 text-muted">Keine Trainings in dieser Woche.</p>
        )}
        {weekSessions.map((session) => (
          <Session
            key={session.id ?? `${session.date}/${session.dayId}`}
            revision={revisionOf(plan, session)}
            session={session}
            exercises={exercises}
            status={renderStatus?.(session)}
          />
        ))}
      </details>
    );
  });
}

/** Name des Modus, wenn der Plan mehrere Abschnitte hat. */
function modeNameOf(plan: Pick<PlanRecord, "weeks" | "revisions">, week: number): string | null {
  const { blocks } = latestRevision(plan).input;
  if (blocks.length < 2 || week >= plan.weeks) return null;
  return modeOfBlock(locateWeek(blocks, week).block).name;
}

function countHints(session: SessionView): number {
  return (
    session.hints.length + session.exercises.reduce((sum, planned) => sum + planned.hints.length, 0)
  );
}

function revisionOf(plan: Pick<PlanRecord, "revisions">, session: SessionView): PlanRevision {
  const revision = plan.revisions[session.revision];
  if (!revision) throw new Error("Zu diesem Training fehlt die Fassung des Plans");
  return revision;
}

interface SessionProps {
  revision: PlanRevision;
  session: SessionView;
  exercises: ExerciseRecord[];
  status: ReactNode;
}

function Session({ revision, session, exercises, status }: SessionProps) {
  const day = findDay(revision.days, session.dayId);
  const shift = revision.input.days.find(({ id }) => id === session.dayId)?.shift;
  const nameOf = (id: string) =>
    exercises.find((exercise) => exercise.id === id)?.name ?? "Unbekannte Übung";

  return (
    <section className="border-t border-line py-4">
      <h3 className="font-semibold">{day?.name}</h3>
      <p className="mb-2 text-sm text-muted">
        {session.date !== null
          ? `${WEEKDAYS[weekdayOf(session.date)]}, ${formatDate(session.date)}`
          : session.skipped
            ? "Übersprungen"
            : "Freier Tag, das Datum wird beim Start gespeichert"}
        {shift && (
          <span className="block">
            Intensität {formatSigned(shift.intensity)} Punkte, Volumen {formatSigned(shift.volume)} %
          </span>
        )}
      </p>
      {status}
      {session.hints.length > 0 && (
        <div className="flex items-start gap-1">
          <div className="flex-1">
            <Notice messages={session.hints.map((hint) => hintText(hint, nameOf))} />
          </div>
          <InfoButton
            title="Hinweise auf viele Sätze"
            explanation={{ formulaIds: ["F8"], steps: [] }}
          />
        </div>
      )}
      <ul>
        {session.exercises.map((planned, index) => (
          // Dieselbe Übung kann zweimal im Training stehen, daher zählt die Position.
          <li key={index} className="mt-4">
            <PlannedExerciseView
              revision={revision}
              session={session}
              planned={planned}
              name={nameOf(planned.exerciseId)}
              unilateral={
                exercises.find((exercise) => exercise.id === planned.exerciseId)?.unilateral ??
                false
              }
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PlannedExerciseViewProps {
  revision: PlanRevision;
  session: SessionView;
  planned: PlannedExercise;
  name: string;
  unilateral: boolean;
}

function PlannedExerciseView({
  revision,
  session,
  planned,
  name,
  unilateral,
}: PlannedExerciseViewProps) {
  const entry = revision.input.exercises.find(
    (candidate) => candidate.exercise.id === planned.exerciseId,
  );
  if (!entry) throw new Error(`Übung ${planned.exerciseId} fehlt in den Eingaben des Plans`);
  const explained = explain(
    planned,
    session,
    revision.input,
    BASE_PARAMS.paramsSchema.parse(revision.params),
  );

  const usesBodyweight = entry.exercise.bodyweightFactor > 0;
  const load = !usesBodyweight
    ? formatKg(planned.loadKg)
    : planned.externalLoadKg === 0
      ? "ohne Zusatzgewicht"
      : `+${formatKg(planned.externalLoadKg)}`;

  return (
    <>
      <h4 className="font-medium">
        {name}
        {unilateral && <span className="font-normal text-muted"> (pro Seite)</span>}
      </h4>
      {entry.blocks && (
        <p className="text-sm text-muted">
          Eigener Verlauf: {modeOfBlock(locateWeek(entry.blocks, planned.point?.position ?? session.week).block).name}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        <InfoButton title={`${name}: Gewicht`} explanation={explained.load}>
          <span className="text-xl font-bold">{load}</span>
        </InfoButton>
        <InfoButton title={`${name}: Sätze`} explanation={explained.sets}>
          <span className="text-lg">{planned.repsPerSet.join(" · ")}</span>
        </InfoButton>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 text-sm">
        <Value label="Intensität">
          <InfoButton title={`${name}: Intensität`} explanation={explained.actualIntensity}>
            {formatPercent(planned.actualIntensity)}
          </InfoButton>
        </Value>
        <Value label="ORM-Prognose">
          <InfoButton title={`${name}: ORM-Prognose`} explanation={explained.orm}>
            {formatKg(planned.ormKg, 1)}
          </InfoButton>
        </Value>
        <Value label="Volumen (Ziel)">
          <InfoButton title={`${name}: Volumen`} explanation={explained.targetVolume}>
            {formatNumber(planned.plannedVolumeKg, 0)} ({formatNumber(planned.targetVolumeKg, 0)})
            kg
          </InfoButton>
        </Value>
        <Value label="Max. Wdh. pro Satz">
          <InfoButton title={`${name}: Wiederholungen pro Satz`} explanation={explained.workReps}>
            {planned.workReps}
          </InfoButton>
        </Value>
      </dl>
      <Notice messages={planned.hints.map((hint) => hintText(hint, () => name))} />
    </>
  );
}

function Value({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-line pt-1">
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
