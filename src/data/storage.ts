/** Bittet den Browser, die Daten nicht von sich aus zu löschen. Manche Browser lehnen das ab. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!("storage" in navigator) || !navigator.storage.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function isStoragePersistent(): Promise<boolean> {
  if (!("storage" in navigator) || !navigator.storage.persisted) return false;
  return navigator.storage.persisted();
}
