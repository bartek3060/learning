const STORAGE_KEY = "tickets.clientId";

let memoryClientId: string | null = null;

export function getClientId(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return stored;
    }
    const created = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    memoryClientId ??= crypto.randomUUID();
    return memoryClientId;
  }
}
