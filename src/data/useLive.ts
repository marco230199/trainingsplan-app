import { liveQuery } from "dexie";
import { useEffect, useState } from "react";

type LiveState<T> = { query: () => Promise<T>; value?: T; error?: unknown };

/**
 * Liest Daten und aktualisiert die Ansicht, sobald sie sich ändern. undefined = lädt noch.
 * Die Abfrage muss stabil sein: eine Repository-Funktion oder useCallback.
 */
export function useLive<T>(query: () => Promise<T>): T | undefined {
  const [state, setState] = useState<LiveState<T>>({ query });
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: (value) => setState({ query, value }),
      error: (error: unknown) => setState({ query, error }),
    });
    return () => subscription.unsubscribe();
  }, [query]);

  if (state.query !== query) return undefined; // Ergebnis gehört noch zur vorherigen Abfrage
  if (state.error !== undefined) throw state.error;
  return state.value;
}
