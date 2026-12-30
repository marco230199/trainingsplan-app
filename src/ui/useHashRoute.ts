import { useSyncExternalStore } from "react";

/** Seiten stehen hinter dem # der Adresse, z. B. #/plaene/neu. So funktionieren Zurück-Taste und Neuladen. */
export function useHashRoute(): string[] {
  const hash = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("hashchange", onChange);
      return () => window.removeEventListener("hashchange", onChange);
    },
    () => window.location.hash,
  );
  return hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}

export function navigate(path: string): void {
  window.location.hash = path;
  window.scrollTo(0, 0);
}
