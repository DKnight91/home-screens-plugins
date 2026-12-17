// The built-in Todoist module's own data route on the hub. It already holds the
// Todoist token from Settings, so this plugin needs no key of its own.
export function todoistUrl(): string {
  return '/api/todoist';
}

export const FETCH_KEY_REGISTRY: Record<string, { ttlMs: number }> = {
  todoist: { ttlMs: 60_000 },
};
