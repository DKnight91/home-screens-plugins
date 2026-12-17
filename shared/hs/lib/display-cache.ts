// The host's display cache, through the plugin SDK. `invalidate` is not part of
// the documented SDK, so it is called only when the host happens to offer it.
export const displayCache = {
  invalidate(key: string): void {
    const cache = (window as unknown as { __HS_SDK__?: { displayCache?: { invalidate?: (k: string) => void } } })
      .__HS_SDK__?.displayCache;
    cache?.invalidate?.(key);
  },
};
