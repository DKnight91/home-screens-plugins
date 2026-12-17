export function createTZDate(timezone?: string): Date {
  if (!timezone) return new Date();

  try {
    const now = new Date();
    // 'en-US' is intentional: `formatToParts` is consumed as integers
    // (parseInt below), so we need a locale that emits ASCII digits
    // — Arabic/Indic locales would emit non-Latin numerals that break
    // parseInt. This is locale-INDEPENDENT machine extraction, not
    // user-facing formatting.
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);

    const hour = get('hour') === 24 ? 0 : get('hour');
    return new Date(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
  } catch {
    // Invalid timezone string — fall back to system default
    return new Date();
  }
}
