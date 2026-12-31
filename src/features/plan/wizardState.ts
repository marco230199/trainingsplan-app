import { today, weekdayOf } from "../../data/dates";
import { newId } from "../../data/id";
import {
  latestRevision,
  type PlanDay,
  type PlanRecord,
  type SettingsRecord,
} from "../../data/schema";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { paramsFor } from "../settings/paramsFor";
import { newBlock, toBlockDrafts } from "./blockDraft";
import type { PlanDraft } from "./buildPlan";
import { toShiftDrafts } from "./dayShiftDraft";

const DAYS_PER_WEEK = 7;
/** Neue Tage landen zwei Tage nach dem letzten, z. B. Montag, Mittwoch, Freitag. */
const DAYS_BETWEEN_SESSIONS = 2;

export type WizardStep = "schedule" | "course" | "exercises" | "params" | "preview";

/** Liegt in App, damit die Eingaben beim Wechsel auf eine andere Seite erhalten bleiben. */
export interface WizardState {
  step: WizardStep;
  draft: PlanDraft;
  /** Nur beim Ändern: Übungen, für die das neueste ORM statt des bisherigen gelten soll. */
  useLatestOrm: string[];
}

/** Übernimmt die Eingaben der aktuellen Fassung zum Bearbeiten. */
export function editWizardState(plan: PlanRecord): WizardState {
  const { days, params, seed, input, schedule } = latestRevision(plan);
  return {
    step: "schedule",
    useLatestOrm: [],
    draft: {
      name: plan.name,
      startDate: plan.startDate,
      schedule: schedule ?? "fixed",
      progression: input.progression ?? "week",
      blocks: toBlockDrafts(input.blocks),
      exerciseBlocks: Object.fromEntries(
        input.exercises.flatMap(({ exercise, blocks }) =>
          blocks ? [[exercise.id, toBlockDrafts(blocks)]] : [],
        ),
      ),
      days,
      dayShifts: toShiftDrafts(days),
      params,
      seed,
      volumes: Object.fromEntries(
        input.exercises.map(({ exercise, startVolume }) => [
          exercise.id,
          {
            kind: startVolume.kind,
            manualKg: startVolume.kind === "manual" ? startVolume.volumeKg : null,
          },
        ]),
      ),
    },
  };
}

export function newSeed(): string {
  return newId();
}

export function newDay(existing: PlanDay[], startDate: string): PlanDay {
  const lastWeekday = existing.at(-1)?.weekdays.at(-1);
  return {
    id: newId(),
    name: `Tag ${existing.length + 1}`,
    weekdays: [
      lastWeekday === undefined
        ? weekdayOf(startDate)
        : (lastWeekday + DAYS_BETWEEN_SESSIONS) % DAYS_PER_WEEK,
    ],
    exerciseIds: [],
  };
}

export function createWizardState(settings: SettingsRecord): WizardState {
  const startDate = today();
  return {
    step: "schedule",
    useLatestOrm: [],
    draft: {
      name: "",
      startDate,
      schedule: "fixed",
      progression: "training",
      blocks: [newBlock(settings)],
      exerciseBlocks: {},
      days: [newDay([], startDate)],
      dayShifts: null,
      volumes: {},
      params: paramsFor(BASE_PARAMS, settings),
      seed: newSeed(),
    },
  };
}
