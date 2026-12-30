import { useCallback, useState } from "react";
import { repositories } from "../../data/repositories";
import type { CustomModeRecord, SettingsRecord } from "../../data/schema";
import { useLive } from "../../data/useLive";
import { CUSTOM_MODE_ID } from "../../engine/modes/blockMode";
import { BASE_PARAMS } from "../../engine/plan/baseParams";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/fields";
import { Loading, Notice, PageTitle, Panel } from "../../ui/layout";
import { navigate } from "../../ui/useHashRoute";
import { MAX_WEEKS, newBlock, toCustomBlock } from "../plan/blockDraft";
import { CourseView } from "../plan/CourseView";
import { paramsFor } from "../settings/paramsFor";
import { toWeekDrafts, toWeekValues, weekProblems, type WeekDraft } from "./weekDraft";
import { WeekTable } from "./WeekTable";

const BACK = { href: "#/modi", label: "Eigene Modi" };
const loadNothing = () => Promise.resolve(null);

/** modeId null = neuer Modus. */
export function CustomModePage({ modeId }: { modeId: string | null }) {
  const load = useCallback(
    () => (modeId === null ? loadNothing() : repositories.customModes.get(modeId)),
    [modeId],
  );
  const mode = useLive<CustomModeRecord | null>(load);
  const settings = useLive(repositories.settings.current);
  if (mode === undefined || !settings) return <Loading />;
  if (modeId !== null && mode === null) {
    return <PageTitle back={BACK}>Diesen Modus gibt es nicht</PageTitle>;
  }
  return <CustomModeForm mode={mode} settings={settings} />;
}

interface CustomModeFormProps {
  mode: CustomModeRecord | null;
  settings: SettingsRecord;
}

function CustomModeForm({ mode, settings }: CustomModeFormProps) {
  const [name, setName] = useState(mode?.name ?? "");
  const [weeks, setWeeks] = useState<WeekDraft[]>(() =>
    mode
      ? toWeekDrafts(mode.weeks)
      : (toCustomBlock(newBlock(settings), settings).custom?.weeks ?? []),
  );
  const [isSaving, setIsSaving] = useState(false);
  const values = toWeekValues(weeks);
  const thresholds = BASE_PARAMS.paramsSchema.safeParse(paramsFor(BASE_PARAMS, settings));
  const problems = [
    ...(name.trim() === "" ? ["Gib dem Modus einen Namen."] : []),
    ...weekProblems(weeks),
  ];

  async function save() {
    if (!values) return;
    setIsSaving(true);
    const draft = { name: name.trim(), weeks: values };
    if (mode) await repositories.customModes.update(mode.id, draft);
    else await repositories.customModes.add(draft);
    navigate("/modi");
  }

  return (
    <>
      <PageTitle back={BACK}>{mode ? mode.name : "Neuer Modus"}</PageTitle>
      <Panel>
        <TextField label="Name des Modus" value={name} onChange={setName} />
        <p className="text-sm text-muted">
          Die Intensität ist der Anteil deines ORM. Beim Volumen sind 100 % das Startvolumen des
          Plans.
        </p>
        <WeekTable weeks={weeks} maxWeeks={MAX_WEEKS} onChange={setWeeks} />
      </Panel>
      {values && (
        <Panel title="So verläuft dein Modus">
          <CourseView
            blocks={[
              {
                modeId: CUSTOM_MODE_ID,
                weeks: values.length,
                params: {},
                custom: { name, weeks: values },
              },
            ]}
            thresholds={thresholds.success ? thresholds.data : null}
          />
        </Panel>
      )}
      <div className="space-y-4">
        <Notice messages={problems} />
        <Button
          variant="primary"
          className="w-full"
          disabled={problems.length > 0 || isSaving}
          onClick={() => void save()}
        >
          Modus speichern
        </Button>
        {mode && (
          <>
            <p className="text-sm text-muted">
              Bestehende Pläne ändern sich dadurch nicht. Sie behalten die Werte, mit denen du sie
              erstellt hast.
            </p>
            <Button
              variant="danger"
              onClick={() => {
                if (!window.confirm(`Modus „${mode.name}“ löschen? Bestehende Pläne bleiben.`)) return;
                void repositories.customModes.remove(mode.id).then(() => navigate("/modi"));
              }}
            >
              Modus löschen
            </Button>
          </>
        )}
      </div>
    </>
  );
}
