import { useState } from "react";
import type { SettingsRecord } from "../../data/schema";
import { formatDate } from "../../data/dates";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_LENGTH = 10;

/** Erinnert, wenn die letzte Sicherung (oder der erste Start) zu lange her ist. */
export function BackupReminder({ settings }: { settings: SettingsRecord }) {
  const [now] = useState(() => Date.now());
  const since = settings.lastBackupAt ?? settings.createdAt;
  const days = (now - Date.parse(since)) / MS_PER_DAY;
  if (days < settings.backupReminderDays) return null;
  return (
    <p className="mb-5 rounded-lg bg-notice-bg px-3 py-2 text-notice">
      {settings.lastBackupAt
        ? `Deine letzte Sicherung ist vom ${formatDate(settings.lastBackupAt.slice(0, ISO_DATE_LENGTH))}.`
        : "Du hast deine Daten noch nie gesichert."}{" "}
      Browserdaten können verloren gehen.{" "}
      <a href="#/einstellungen" className="font-semibold underline underline-offset-2">
        Jetzt sichern
      </a>
    </p>
  );
}
