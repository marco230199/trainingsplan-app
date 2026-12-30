import { useState } from "react";
import { formatDate, isIsoDate, today } from "../../data/dates";
import { latestBodyweight, repositories } from "../../data/repositories";
import type { UserRecord } from "../../data/schema";
import { formatKg } from "../../engine/format";
import { Button } from "../../ui/Button";
import { NumberField, TextField } from "../../ui/fields";

export function BodyweightForm({ user }: { user: UserRecord }) {
  const [kg, setKg] = useState<number | null>(latestBodyweight(user));
  const [date, setDate] = useState(today);
  const isValid = kg !== null && kg > 0 && isIsoDate(date);

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid) void repositories.users.addBodyweight({ date, kg });
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Körpergewicht" unit="kg" value={kg} onChange={setKg} />
        <TextField label="Datum" type="date" value={date} onChange={setDate} />
      </div>
      <Button type="submit" disabled={!isValid}>
        Körpergewicht speichern
      </Button>
      {user.bodyweights.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-accent">Verlauf</summary>
          <ul>
            {user.bodyweights.toReversed().map((entry) => (
              <li key={entry.date} className="flex justify-between border-t border-line py-2">
                <span>{formatDate(entry.date)}</span>
                <span>{formatKg(entry.kg)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </form>
  );
}
