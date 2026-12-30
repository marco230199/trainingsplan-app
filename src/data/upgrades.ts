/**
 * Hebt Daten aus früheren Versionen an. Datenbank und Sicherungen nutzen dieselben Schritte.
 * Die Zahlen stehen absichtlich fest hier: Spätere neue Standardwerte dürfen alte Daten nicht ändern.
 */
type StoredParams = Record<string, number>;

/** Bis Datenversion 2 hatte jeder Trainingstag genau einen Wochentag. */
export function upgradePlanToVersion3(plan: {
  revisions: { days: { weekday?: number; weekdays?: number[] }[] }[];
}): void {
  for (const revision of plan.revisions) {
    for (const day of revision.days) {
      if (day.weekday === undefined) continue;
      day.weekdays = [day.weekday];
      delete day.weekday;
    }
  }
}

const FORMER_MODE = "progressive-overload";
/** Diese Werte gehören seit Version 4 zum Abschnitt, alle anderen zum ganzen Plan. */
const MODE_KEYS = ["weeklyVolumeRate", "intensityMin", "intensityMax", "intensityStep"];

function splitParams(params: StoredParams): { base: StoredParams; mode: StoredParams } {
  const entries = Object.entries(params);
  return {
    base: Object.fromEntries(entries.filter(([key]) => !MODE_KEYS.includes(key))),
    mode: Object.fromEntries(entries.filter(([key]) => MODE_KEYS.includes(key))),
  };
}

/** Bis Datenversion 3 hatte jeder Plan genau einen Modus. Daraus wird ein Abschnitt. */
export function upgradePlanToVersion4(plan: {
  modeId?: string;
  revisions: {
    params: StoredParams;
    input: { weeks?: number; blocks?: { modeId: string; weeks: number; params: StoredParams }[] };
  }[];
}): void {
  for (const revision of plan.revisions) {
    const { input } = revision;
    if (input.weeks === undefined) continue;
    const { base, mode } = splitParams(revision.params);
    revision.params = { ...base, maxIntensityRise: 0.1, maxVolumeRise: 0.2 };
    input.blocks = [
      { modeId: FORMER_MODE, weeks: input.weeks, params: { startVolumeShare: 1, ...mode } },
    ];
    delete input.weeks;
  }
  delete plan.modeId;
}

/** Seit Datenversion 5 ist einstellbar, mit wie vielen Wochen davor ein Anstieg verglichen wird. */
export function upgradePlanToVersion5(plan: { revisions: { params: StoredParams }[] }): void {
  for (const revision of plan.revisions) {
    revision.params = { riseComparisonWeeks: 2, ...revision.params };
  }
}

export function upgradeSettingsToVersion4(settings: {
  paramOverrides: Record<string, StoredParams>;
}): void {
  const former = settings.paramOverrides[FORMER_MODE];
  if (!former) return;
  const { base, mode } = splitParams(former);
  settings.paramOverrides = { ...settings.paramOverrides, base, [FORMER_MODE]: mode };
}
