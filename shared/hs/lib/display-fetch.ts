// Same-origin fetch from the wall. The display proves itself with its cookie,
// which the browser sends on its own, so nothing is added here.
export function displayFetch(input: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  return fetch(input, { credentials: 'same-origin', ...init, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}
