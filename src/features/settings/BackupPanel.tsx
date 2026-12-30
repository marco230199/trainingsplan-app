import { useState } from "react";
import { formatDate, today } from "../../data/dates";
import { readBackup, type BackupCheck } from "../../data/backup";
import { repositories } from "../../data/repositories";
import { DEFAULT_BACKUP_REMINDER_DAYS, type SettingsRecord } from "../../data/schema";
import { isStoragePersistent, requestPersistentStorage } from "../../data/storage";
import { useLive } from "../../data/useLive";
import { Button } from "../../ui/Button";
import { NumberField } from "../../ui/fields";
import { Notice, Panel } from "../../ui/layout";

const ISO_DATE_LENGTH = 10;

export function BackupPanel({ settings }: { settings: SettingsRecord }) {
  const [reminderDays, setReminderDays] = useState<number | null>(settings.backupReminderDays);
  const reminderValid = reminderDays !== null && reminderDays >= 1;

  async function exportJson() {
    const exportedAt = new Date().toISOString();
    const json = await repositories.backup.exportJson(exportedAt);
    download(`trainingsplan-${today()}.json`, "application/json", json);
    await repositories.settings.update({ lastBackupAt: exportedAt });
  }

  async function exportCsv() {
    download(
      `saetze-${today()}.csv`,
      "text/csv;charset=utf-8",
      await repositories.backup.exportCsv(),
    );
  }

  return (
    <Panel title="Datensicherung">
      <p>
        Alle Daten liegen nur in diesem Browser. Löschst du die Browserdaten, sind sie weg. Sichere
        sie deshalb regelmäßig als Datei.
      </p>
      <Button variant="primary" className="w-full" onClick={() => void exportJson()}>
        Alles sichern (JSON)
      </Button>
      <p className="text-sm text-muted">
        {settings.lastBackupAt
          ? `Letzte Sicherung: ${formatDate(settings.lastBackupAt.slice(0, ISO_DATE_LENGTH))}`
          : "Noch keine Sicherung"}
      </p>
      <Button className="w-full" onClick={() => void exportCsv()}>
        Sätze als Tabelle (CSV)
      </Button>
      <RestoreBackup />
      <PersistenceStatus />
      <NumberField
        label="An Sicherung erinnern nach"
        unit="Tagen"
        value={reminderDays}
        error={reminderValid ? undefined : "Gib mindestens 1 Tag ein."}
        hint={`Standard: ${DEFAULT_BACKUP_REMINDER_DAYS} Tage`}
        onChange={(value) => {
          setReminderDays(value);
          if (value !== null && value >= 1) {
            void repositories.settings.update({ backupReminderDays: value });
          }
        }}
      />
    </Panel>
  );
}

function RestoreBackup() {
  const [check, setCheck] = useState<BackupCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function restore(backup: Extract<BackupCheck, { ok: true }>["backup"]) {
    if (!window.confirm("Alle aktuellen Daten durch die Sicherung ersetzen?")) return;
    try {
      await repositories.backup.restore(backup);
      // Neu laden, damit keine Ansicht mehr mit den alten Daten arbeitet.
      window.location.hash = "/training";
      window.location.reload();
    } catch {
      setError("Das Einspielen hat nicht geklappt. Deine bisherigen Daten sind unverändert.");
    }
  }

  return (
    <div className="space-y-3 border-t border-line pt-3">
      <label className="block">
        <span className="mb-1 block font-medium">Sicherung einspielen</span>
        <input
          type="file"
          accept=".json,application/json"
          className="control"
          onChange={(event) => {
            const file = event.target.files?.[0];
            setCheck(null);
            setError(null);
            if (file) void file.text().then((text) => setCheck(readBackup(text)));
          }}
        />
      </label>
      {check && !check.ok && <Notice messages={[check.message]} />}
      {error && <Notice messages={[error]} />}
      {check?.ok && (
        <>
          <p>
            Sicherung vom {formatDate(check.backup.exportedAt.slice(0, ISO_DATE_LENGTH))}:{" "}
            {check.backup.plans.length} Pläne, {check.backup.loggedSessions.length} Trainings,{" "}
            {check.backup.exercises.length} Übungen
          </p>
          <Button onClick={() => void restore(check.backup)}>Aktuelle Daten ersetzen</Button>
        </>
      )}
    </div>
  );
}

function PersistenceStatus() {
  const initial = useLive(isStoragePersistent);
  const [requested, setRequested] = useState<boolean | null>(null);
  const isPersistent = requested ?? initial;
  if (isPersistent === undefined) return null;
  return (
    <div className="border-t border-line pt-3">
      {isPersistent ? (
        <p>Der Browser löscht die Daten nicht von sich aus.</p>
      ) : (
        <>
          <p className="mb-2">
            {requested === null
              ? "Der Browser darf die Daten bei Platzmangel löschen."
              : "Der Browser hat dauerhaften Speicher abgelehnt. Sichere deine Daten regelmäßig."}
          </p>
          <Button onClick={() => void requestPersistentStorage().then(setRequested)}>
            Dauerhaften Speicher anfragen
          </Button>
        </>
      )}
    </div>
  );
}

function download(fileName: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Erst später freigeben, sonst brechen manche Browser den Download ab.
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_GRACE_MS);
}

const DOWNLOAD_GRACE_MS = 60_000;
