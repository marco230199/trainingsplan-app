import { useState } from "react";
import { repositories } from "../../data/repositories";
import { DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS, type SettingsRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { PLAN_MODES, type AnyParamSet } from "../../engine/modes";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { Button } from "../../ui/Button";
import { NumberField } from "../../ui/fields";
import { Loading, PageTitle, Panel } from "../../ui/layout";
import { BackupPanel } from "./BackupPanel";
import { ParamFields } from "./ParamFields";
import { paramsFor } from "./paramsFor";

export function SettingsPage() {
  const settings = useLive(repositories.settings.current);
  if (!settings) return <Loading />;
  return <SettingsForm settings={settings} />;
}

function SettingsForm({ settings }: { settings: SettingsRecord }) {
  const [accurateUpTo, setAccurateUpTo] = useState<number | null>(
    settings.estimateAccurateUpToReps,
  );
  const accurateUpToValid = accurateUpTo !== null && accurateUpTo >= 1;

  return (
    <>
      <PageTitle back={{ href: "#/mehr", label: "Mehr" }}>Einstellungen</PageTitle>
      <BackupPanel settings={settings} />
      <p className="mb-4">
        Diese Werte gelten als Vorgabe für neue Pläne. Gültige Änderungen werden sofort gespeichert.
      </p>
      {[BASE_PARAMS, ...PLAN_MODES].map((set) => (
        <ParamSetEditor
          key={set.id}
          set={set}
          title={set === BASE_PARAMS ? set.name : `Modus „${set.name}“`}
          settings={settings}
        />
      ))}
      <Panel title="ORM schätzen">
        <NumberField
          label="Genau genug bis"
          unit="Wdh."
          value={accurateUpTo}
          error={accurateUpToValid ? undefined : "Gib mindestens 1 Wiederholung ein."}
          onChange={(value) => {
            setAccurateUpTo(value);
            if (value !== null && value >= 1) {
              void repositories.settings.update({ estimateAccurateUpToReps: value });
            }
          }}
          hint={`Bei mehr Wiederholungen erscheint ein Hinweis auf geringere Genauigkeit. Standard: ${DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS} Wdh.`}
        />
        {accurateUpTo !== DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS && (
          <Button
            onClick={() => {
              setAccurateUpTo(DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS);
              void repositories.settings.update({
                estimateAccurateUpToReps: DEFAULT_ESTIMATE_ACCURATE_UP_TO_REPS,
              });
            }}
          >
            Zurücksetzen
          </Button>
        )}
      </Panel>
    </>
  );
}

interface ParamSetEditorProps {
  set: AnyParamSet;
  title: string;
  settings: SettingsRecord;
}

function ParamSetEditor({ set, title, settings }: ParamSetEditorProps) {
  const [params, setParams] = useState<Record<string, number | null>>(() =>
    paramsFor(set, settings),
  );

  function changeParams(next: Record<string, number | null>) {
    setParams(next);
    // Gespeichert wird erst, wenn alle Werte zusammenpassen. Bis dahin steht am Feld, was fehlt.
    const checked = set.paramsSchema.safeParse(next);
    if (checked.success) void repositories.settings.setParams(set.id, set.defaults, checked.data);
  }

  return (
    <details className="mb-5 rounded-xl border border-line bg-surface px-4">
      <summary className="flex min-h-14 cursor-pointer items-center">
        <h2 className="text-lg font-semibold">{title}</h2>
      </summary>
      <div className="space-y-4 pb-4">
        <ParamFields
          set={set}
          params={params}
          onChange={(key, value) => changeParams({ ...params, [key]: value })}
        />
        <Button onClick={() => changeParams(set.defaults)}>Zurücksetzen auf Standard</Button>
      </div>
    </details>
  );
}
