import { isIsoDate } from "../../data/dates";
import { newId } from "../../data/id";
import type { CustomModeRecord, SettingsRecord } from "../../data/schema";
import { DEFAULT_MODE, getPlanMode } from "../../engine/modes";
import { CUSTOM_MODE_ID } from "../../engine/modes/blockMode";
import { planCourse } from "../../engine/plan/course";
import type { PlanBlock, WeekValues } from "../../engine/types";
import {
  roundForTable,
  toWeekDrafts,
  toWeekValues,
  weekProblems,
  type WeekDraft,
} from "../modes/weekDraft";
import { checkParams } from "../settings/checkParams";
import { paramsFor } from "../settings/paramsFor";

const DEFAULT_WEEKS = 8;
/** Technische Grenze gegen Tippfehler, entspricht zehn Jahren. */
export const MAX_WEEKS = 520;

/** Name in Plänen, solange der Nutzer keinen vergeben hat. */
export const UNNAMED_MODE = "Eigener Verlauf";

/** Wochentabelle eines Abschnitts mit eigenem Modus. */
export interface CustomDraft {
  name: string;
  /** Gespeicherter Modus, aus dem die Tabelle stammt. */
  sourceId: string | null;
  weeks: WeekDraft[];
}

/** Planabschnitt während der Eingabe. null = Feld leer oder keine Zahl. */
export interface BlockDraft {
  /** Nur für die Anzeige, wird nicht gespeichert. */
  key: string;
  modeId: string;
  /** Bei eigenen Modi zählt stattdessen die Länge der Tabelle. */
  weeks: number | null;
  params: Record<string, number | null>;
  custom: CustomDraft | null;
  /** Freiwillig, nur bei freien Tagen und Modi mit einem Endwert. */
  targetDate?: string | null;
}

/** Neuer Abschnitt mit den Vorgaben aus den Einstellungen. */
export function newBlock(
  settings: SettingsRecord,
  modeId = DEFAULT_MODE.id,
  weeks: number | null = DEFAULT_WEEKS,
): BlockDraft {
  return {
    key: newId(),
    modeId,
    weeks,
    params: paramsFor(getPlanMode(modeId), settings),
    custom: null,
  };
}

function customBlock(custom: CustomDraft): BlockDraft {
  return { key: newId(), modeId: CUSTOM_MODE_ID, weeks: null, params: {}, custom };
}

/** Übernimmt einen gespeicherten Modus als Kopie. */
export function blockFromMode({ id, name, weeks }: CustomModeRecord): BlockDraft {
  return customBlock({ name, sourceId: id, weeks: toWeekDrafts(weeks) });
}

/** Macht aus dem bisherigen Abschnitt eine Tabelle, in der sich jede Woche ändern lässt. */
export function toCustomBlock(block: BlockDraft, settings: SettingsRecord): BlockDraft {
  const planBlocks =
    toPlanBlocks([block]) ?? toPlanBlocks([newBlock(settings, block.custom ? undefined : block.modeId)]);
  return customBlock({
    name: "",
    sourceId: null,
    weeks: toWeekDrafts(planBlocks ? weekValuesOf(planBlocks) : []),
  });
}

/** Wochenwerte beliebiger Abschnitte. Bei ausgeloster Intensität gilt die Mitte des Bereichs. */
function weekValuesOf(blocks: PlanBlock[]): WeekValues[] {
  return planCourse(blocks).map(({ intensityMin, intensityMax, volumeShare }) => ({
    intensity: roundForTable((intensityMin + intensityMax) / 2),
    volumeShare: roundForTable(volumeShare),
  }));
}

export function toBlockDrafts(blocks: readonly PlanBlock[]): BlockDraft[] {
  return blocks.map(({ modeId, weeks, params, custom, targetDate }) => ({
    key: newId(),
    modeId,
    weeks,
    params,
    custom: custom
      ? { name: custom.name, sourceId: null, weeks: toWeekDrafts(custom.weeks) }
      : null,
    targetDate: targetDate ?? null,
  }));
}

/** Kopie mit eigenen Kennungen, z. B. als Ausgangspunkt für eine einzelne Übung. */
export function copyBlocks(blocks: readonly BlockDraft[]): BlockDraft[] {
  return blocks.map((block) => ({ ...block, key: newId() }));
}

function blockWeeks({ weeks, custom }: BlockDraft): number | null {
  return custom ? custom.weeks.length : weeks;
}

/** Bisher eingegebene Wochen, leere Felder zählen 0. */
export function weeksOf(blocks: readonly BlockDraft[]): number {
  return blocks.reduce((sum, block) => sum + (blockWeeks(block) ?? 0), 0);
}

export function courseProblems(blocks: readonly BlockDraft[]): string[] {
  if (blocks.length === 0) return ["Füge mindestens einen Abschnitt hinzu."];
  const problems = blocks.flatMap((block, index) => {
    const messages = blockProblems(block);
    return blocks.length === 1
      ? messages
      : messages.map((message) => `Abschnitt ${index + 1}: ${message}`);
  });
  if (weeksOf(blocks) > MAX_WEEKS) {
    problems.push(`Mehr als ${MAX_WEEKS} Wochen lassen sich nicht berechnen.`);
  }
  return problems;
}

function blockProblems(block: BlockDraft): string[] {
  const target =
    block.targetDate && !isIsoDate(block.targetDate) ? ["Gib ein gültiges Zieldatum an."] : [];
  return [...(block.custom ? weekProblems(block.custom.weeks) : modeProblems(block)), ...target];
}

function modeProblems(block: BlockDraft): string[] {
  const messages = checkParams(getPlanMode(block.modeId), block.params).map(
    ({ message }) => message,
  );
  const { weeks } = block;
  if (weeks === null || !Number.isInteger(weeks) || weeks < 1) {
    messages.unshift("Gib die Dauer als ganze Zahl ab 1 Woche an.");
  }
  return messages;
}

/** Abschnitte für den Rechenkern. null, solange Angaben fehlen oder ungültig sind. */
export function toPlanBlocks(blocks: readonly BlockDraft[]): PlanBlock[] | null {
  if (courseProblems(blocks).length > 0) return null;
  return blocks.map((block): PlanBlock => {
    const { modeId, params, custom, targetDate } = block;
    const weeks = blockWeeks(block) ?? 0;
    const target = targetDate ? { targetDate } : {};
    if (!custom) {
      return {
        modeId,
        weeks,
        params: getPlanMode(modeId).paramsSchema.parse(params),
        ...(getPlanMode(modeId).hasTarget ? target : {}),
      };
    }
    return {
      modeId,
      weeks,
      params: {},
      custom: { name: custom.name.trim() || UNNAMED_MODE, weeks: toWeekValues(custom.weeks) ?? [] },
      ...target,
    };
  });
}
