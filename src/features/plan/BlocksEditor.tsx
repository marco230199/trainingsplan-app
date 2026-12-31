import type { CustomModeRecord, SettingsRecord } from "../../data/schema";
import { getPlanMode, PLAN_MODES, type AnyPlanMode } from "../../engine/modes";
import { CUSTOM_MODE_ID } from "../../engine/modes/blockMode";
import { Button } from "../../ui/Button";
import { NumberField, SelectField, TextField } from "../../ui/fields";
import { Panel } from "../../ui/layout";
import { checkParams } from "../settings/checkParams";
import { InfoButton } from "../sources/InfoButton";
import {
  blockFromMode,
  newBlock,
  toCustomBlock,
  UNNAMED_MODE,
  type BlockDraft,
} from "./blockDraft";
import { CustomBlockFields } from "./CustomBlockFields";

interface BlocksEditorProps {
  blocks: BlockDraft[];
  settings: SettingsRecord;
  customModes: CustomModeRecord[];
  /** Vor jeder Überschrift, z. B. der Name der Übung. */
  titlePrefix?: string;
  /** Freie Tage: Modi mit einem Endwert können ein Zieldatum haben. */
  isFree: boolean;
  onChange: (blocks: BlockDraft[]) => void;
}

/** Abschnitte hintereinander, für den ganzen Plan oder eine einzelne Übung. */
export function BlocksEditor({
  blocks,
  settings,
  customModes,
  titlePrefix,
  isFree,
  onChange,
}: BlocksEditorProps) {
  const replace = (key: string, changed: BlockDraft) =>
    onChange(blocks.map((block) => (block.key === key ? { ...changed, key } : block)));

  const moveUp = (index: number) => {
    const reordered = [...blocks];
    const [moved] = reordered.splice(index, 1);
    if (moved) reordered.splice(index - 1, 0, moved);
    onChange(reordered);
  };

  const titleOf = (index: number) =>
    [titlePrefix, blocks.length > 1 ? `Abschnitt ${index + 1}` : undefined]
      .filter((part) => part !== undefined)
      .join(": ");

  return (
    <>
      {blocks.map((block, index) => (
        <BlockEditor
          key={block.key}
          block={block}
          title={titleOf(index)}
          isFree={isFree}
          settings={settings}
          customModes={customModes}
          onChange={(changed) => replace(block.key, changed)}
          onMoveUp={index > 0 ? () => moveUp(index) : null}
          onRemove={
            blocks.length > 1 ? () => onChange(blocks.filter(({ key }) => key !== block.key)) : null
          }
        />
      ))}
      <Button className="mb-5 w-full" onClick={() => onChange([...blocks, newBlock(settings)])}>
        Abschnitt hinzufügen
      </Button>
    </>
  );
}

interface BlockEditorProps {
  block: BlockDraft;
  /** Leer, wenn der Plan nur einen Abschnitt hat. */
  title: string;
  isFree: boolean;
  settings: SettingsRecord;
  customModes: CustomModeRecord[];
  onChange: (block: BlockDraft) => void;
  onMoveUp: (() => void) | null;
  onRemove: (() => void) | null;
}

function BlockEditor({
  block,
  title,
  isFree,
  settings,
  customModes,
  onChange,
  onMoveUp,
  onRemove,
}: BlockEditorProps) {
  const { custom } = block;
  const savedMode = customModes.find(({ id }) => id === custom?.sourceId);
  const options = [
    ...PLAN_MODES.map(({ id, name }) => ({ value: id, label: name })),
    ...customModes.map(({ id, name }) => ({ value: id, label: `Eigener Modus: ${name}` })),
    { value: CUSTOM_MODE_ID, label: UNNAMED_MODE },
  ];

  // Beim Wechsel gelten die Vorgaben des neuen Modus. Eine leere Tabelle gibt es nicht:
  // „Eigener Verlauf“ beginnt mit den Werten des bisherigen Abschnitts.
  function changeMode(value: string) {
    const saved = customModes.find(({ id }) => id === value);
    const changed = saved
      ? blockFromMode(saved)
      : value === CUSTOM_MODE_ID
        ? toCustomBlock(block, settings)
        : newBlock(settings, value, custom ? custom.weeks.length : block.weeks);
    onChange({ ...changed, targetDate: block.targetDate ?? null });
  }

  return (
    <Panel {...(title === "" ? {} : { title })}>
      <SelectField
        label="Modus"
        value={savedMode?.id ?? block.modeId}
        options={options}
        onChange={changeMode}
        hint={
          <p>
            {custom
              ? "Du legst jede Woche selbst fest: Intensität in % des ORM, Volumen in % des Startvolumens."
              : getPlanMode(block.modeId).description}
          </p>
        }
      />
      {custom ? (
        <CustomBlockFields
          // Nach einem Wechsel des Modus sollen keine alten Eingaben stehen bleiben.
          key={custom.sourceId ?? CUSTOM_MODE_ID}
          custom={savedMode ? custom : { ...custom, sourceId: null }}
          onChange={(changed) => onChange({ ...block, custom: changed })}
        />
      ) : (
        <ModeFields mode={getPlanMode(block.modeId)} block={block} onChange={onChange} />
      )}
      {(custom !== null || getPlanMode(block.modeId).hasTarget) &&
        (isFree ? (
          <TextField
            label="Zieldatum (freiwillig)"
            type="date"
            value={block.targetDate ?? ""}
            onChange={(date) => onChange({ ...block, targetDate: date === "" ? null : date })}
            hint="Bis dahin soll das Ende dieses Abschnitts erreicht sein. Fallen Trainings aus, werden die Schritte größer. Ohne Zieldatum dauert der Plan einfach länger."
          />
        ) : (
          <p className="text-sm text-muted">
            Mit festen Wochentagen endet der Abschnitt immer am letzten geplanten Termin, auch wenn
            Trainings ausfallen. Ein eigenes Zieldatum gibt es bei freien Tagen.
          </p>
        ))}
      {(onMoveUp || onRemove) && (
        <div className="flex flex-wrap gap-3">
          {onMoveUp && <Button onClick={onMoveUp}>Nach oben</Button>}
          {onRemove && (
            <Button variant="danger" onClick={onRemove}>
              Abschnitt entfernen
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

interface ModeFieldsProps {
  mode: AnyPlanMode;
  block: BlockDraft;
  onChange: (block: BlockDraft) => void;
}

/** Dauer und Werte eines fertigen Modus. */
function ModeFields({ mode, block, onChange }: ModeFieldsProps) {
  const problems = new Map(
    checkParams(mode, block.params).map(({ key, message }) => [key, message]),
  );
  const formulaIds = [...new Set(mode.paramFields.map((field) => field.formulaId))];
  return (
    <>
      <NumberField
        label="Dauer"
        unit="Wo."
        value={block.weeks}
        onChange={(weeks) => onChange({ ...block, weeks })}
      />
      <div className="grid grid-cols-2 items-end gap-3">
        {mode.paramFields.map((field) => (
          <NumberField
            // Der Modus gehört zum Schlüssel, damit kein getippter Text ins Feld des nächsten rutscht.
            key={`${mode.id}/${field.key}`}
            label={field.label}
            unit={field.unit}
            isPercent={field.isPercent}
            value={block.params[field.key] ?? null}
            error={problems.get(field.key)}
            onChange={(value) =>
              onChange({ ...block, params: { ...block.params, [field.key]: value } })
            }
          />
        ))}
      </div>
      <InfoButton
        title={mode.name}
        explanation={{
          formulaIds,
          steps: mode.paramFields.map((field) => `${field.label}: ${field.explanation}`),
        }}
      >
        <span className="text-sm">Was bedeuten die Werte?</span>
      </InfoButton>
    </>
  );
}
