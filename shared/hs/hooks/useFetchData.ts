// The host's polling hook, through the plugin SDK.
export function useFetchData<T>(url: string | null, intervalMs: number): [T | null, string | null] {
  return window.__HS_SDK__!.useFetchData<T>(url, intervalMs);
}
