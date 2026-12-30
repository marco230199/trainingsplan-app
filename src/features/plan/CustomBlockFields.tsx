import { useState } from "react";
import { repositories } from "../../data/repositories";
import { Button } from "../../ui/Button";
import { TextField } from "../../ui/fields";
import { toWeekValues } from "../modes/weekDraft";
import { WeekTable } from "../modes/WeekTable";
import { MAX_WEEKS, type CustomDraft } from "./blockDraft";

interface CustomBlockFieldsProps {
  custom: CustomDraft;
  onChange: (custom: CustomDraft) => void;
}

/** Wochentabelle eines Abschnitts, auf Wunsch als eigener Modus gespeichert. */
export function CustomBlockFields({ custom, onChange }: CustomBlockFieldsProps) {
  const [isSaving, setIsSaving] = useState(false);
  const values = toWeekValues(custom.weeks);
  const name = custom.name.trim();

  async function saveAsMode() {
    if (!values) return;
    setIsSaving(true);
    const sourceId = await repositories.customModes.add({ name, weeks: values });
    setIsSaving(false);
    onChange({ ...custom, name, sourceId });
  }

  return (
    <>
      <WeekTable
        weeks={custom.weeks}
        maxWeeks={MAX_WEEKS}
        onChange={(weeks) => onChange({ ...custom, weeks })}
      />
      {custom.sourceId === null ? (
        <div className="space-y-3">
          <TextField
            label="Name des Modus"
            value={custom.name}
            onChange={(changed) => onChange({ ...custom, name: changed })}
          />
          <Button
            className="w-full"
            disabled={!values || name === "" || isSaving}
            onClick={() => void saveAsMode()}
          >
            Für weitere Pläne speichern
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Gespeichert unter „Mehr“ → „Eigene Modi“. Änderungen an der Tabelle hier gelten nur für
          diesen Plan.
        </p>
      )}
    </>
  );
}
