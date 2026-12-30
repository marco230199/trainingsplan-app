/** Ein ausgeführter Arbeitssatz. Aufwärmsätze und ausgelassene Sätze gehören nicht dazu. */
export interface PerformedSet {
  /** Systemlast in kg. */
  loadKg: number;
  reps: number;
  /** Für diesen Tag gültiges ORM (Systemlast), null = unbekannt. */
  ormKg: number | null;
}

export interface PerformedSummary {
  sets: number;
  totalReps: number;
  volumeKg: number;
  ormKg: number | null;
  /** Mittlere Intensität als Anteil. null ohne ORM oder ohne geschaffte Wiederholung. */
  intensity: number | null;
}

/**
 * Volumen und Intensität einer Übung in einem Training. Reine Rechnung, Definition aus der Anleitung:
 * intensity = volumen / (gesamtWiederholungen * orm)
 */
export function summarizePerformed(sets: PerformedSet[]): PerformedSummary {
  const totalReps = sets.reduce((sum, set) => sum + set.reps, 0);
  const volumeKg = sets.reduce((sum, set) => sum + set.reps * set.loadKg, 0);
  const ormKg = sets.find((set) => set.ormKg !== null)?.ormKg ?? null;
  return {
    sets: sets.length,
    totalReps,
    volumeKg,
    ormKg,
    intensity: ormKg === null || totalReps === 0 ? null : volumeKg / (totalReps * ormKg),
  };
}
