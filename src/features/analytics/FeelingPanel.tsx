import { formatDate, type IsoDate } from "../../data/dates";
import type { Feeling } from "../../data/schema";
import { Panel } from "../../ui/layout";
import { FEELINGS } from "../tracking/feelings";

const SHOWN_ENTRIES = 8;

interface FeelingPanelProps {
  exerciseName: string;
  /** Neueste zuerst. */
  entries: { sessionId: string; date: IsoDate; feeling: Feeling }[];
}

/** Bewertungen aus dem einfachen Tracking: Summen und die letzten Trainings. */
export function FeelingPanel({ exerciseName, entries }: FeelingPanelProps) {
  if (entries.length === 0) return null;
  return (
    <Panel title={`${exerciseName}: So hat es sich angefühlt`}>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {FEELINGS.map(({ id, label, fill }) => (
          <div key={id} className={`flex flex-col rounded-lg px-1 py-2 text-on-feeling ${fill}`}>
            <dt className="order-2 text-sm">{label}</dt>
            <dd className="text-2xl font-bold">
              {entries.filter(({ feeling }) => feeling === id).length}
            </dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="mb-1 text-sm text-muted">Letzte Trainings</h3>
        <ul className="divide-y divide-line">
          {entries.slice(0, SHOWN_ENTRIES).map(({ sessionId, date, feeling }) => {
            const option = FEELINGS.find(({ id }) => id === feeling);
            return (
              <li key={sessionId} className="flex min-h-10 items-center gap-3">
                <span aria-hidden className={`size-4 rounded-full ${option?.fill}`} />
                <span className="flex-1">{option?.label}</span>
                <span className="text-sm text-muted">{formatDate(date)}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Panel>
  );
}
