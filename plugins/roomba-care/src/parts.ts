// Pure helpers: pick the Roomba part sensors out of Home Assistant's
// /api/states and turn each into a row for the countdown list. No React, so
// they are unit-tested in node.
//
// Where the numbers come from (Roomba+ integration, johnnyh1975/ha_roomba_plus):
//   Prime robots (Roomba Max 705, Combo 105/405/505):
//     sensor.<robot>_prime_part_<id>   state = amount left, unit from the cloud
//     (hours, routines, evacuations…); attributes part_id, count_type,
//     count_used, level (ok/soon/due/overdue), due.
//   Classic robots (i/s/j/600/900):
//     sensor.<robot>_filter_remaining_hours, _brush_remaining_hours, and
//     (off by default) _side_brush_remaining_hours; attributes may carry
//     level/used/due from the integration's maintenance tracker.

export interface HAState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

export type Level = 'ok' | 'soon' | 'due' | 'overdue';

export interface Part {
  id: string;
  name: string;
  remaining: number;
  unit: string;
  /** 0..1 left, or null when the full interval is unknown. */
  fraction: number | null;
  level: Level;
  /** Date the part is due, when Roomba+ gives one. */
  due: Date | null;
}

const CLASSIC_RE = /^sensor\..+_(filter|brush|side_brush|main_brush|clean_base_bag)_remaining_hours$/;
const LEVEL_RANK: Record<Level, number> = { overdue: 3, due: 2, soon: 1, ok: 0 };

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** True for a Roomba+ part sensor (Prime or Classic). */
export function isPartSensor(s: HAState): boolean {
  if (!s.entity_id.startsWith('sensor.')) return false;
  const a = s.attributes ?? {};
  if (a.part_id != null && a.count_type != null) return true;
  return CLASSIC_RE.test(s.entity_id);
}

/** "Roomba Maintenance – Main Brush(es)" → "Main Brush(es)". */
export function partName(s: HAState): string {
  const raw = String(s.attributes?.friendly_name ?? s.entity_id);
  const m = /maintenance\s*[–—-]\s*(.+)$/i.exec(raw);
  if (m) return m[1].trim();
  const id = s.entity_id.replace(/^sensor\./, '');
  const classic = /_(filter|brush|side_brush|main_brush|clean_base_bag)_remaining_hours$/.exec(id);
  if (classic) {
    const label = classic[1] === 'brush' ? 'brushes' : classic[1];
    const words = label.replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return raw;
}

/** Short unit for the row: "h", "runs", "empties". */
export function shortUnit(unit: string, amount: number): string {
  const u = unit.toLowerCase();
  if (u === 'h' || u.startsWith('hour')) return 'h';
  if (u === 'd' || u.startsWith('day')) return amount === 1 ? 'day' : 'days';
  if (u.startsWith('routine') || u.startsWith('mission')) return amount === 1 ? 'run' : 'runs';
  if (u.startsWith('evac')) return amount === 1 ? 'empty' : 'empties';
  if (u.startsWith('pad wash')) return amount === 1 ? 'wash' : 'washes';
  if (u === '%') return '%';
  return unit;
}

function parseDue(v: unknown): Date | null {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v.length === 10 ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toPart(s: HAState, soonPercent: number): Part | null {
  const remaining = num(s.state);
  if (remaining == null) return null; // unavailable / unknown
  const a = s.attributes ?? {};
  const unit = String(a.unit_of_measurement ?? (CLASSIC_RE.test(s.entity_id) ? 'h' : ''));
  // `used` (Roomba+ maintenance tracker) is the share of the interval used,
  // 0 … 1+. Prime sensors also carry `count_used` in the same unit as the
  // state, which gives the interval when the tracker has no entry yet.
  const share = num(a.used);
  const countUsed = num(a.count_used);
  let fraction: number | null = null;
  if (share != null && share >= 0) {
    fraction = Math.max(0, Math.min(1, 1 - share));
  } else if (countUsed != null && countUsed + Math.max(0, remaining) > 0) {
    fraction = Math.max(0, remaining) / (countUsed + Math.max(0, remaining));
  } else if (unit === '%') {
    fraction = Math.max(0, Math.min(1, remaining / 100));
  }
  let level: Level;
  const given = String(a.level ?? '');
  if (given in LEVEL_RANK) level = given as Level;
  else if (remaining <= 0) level = 'due';
  else if (fraction != null && fraction * 100 < soonPercent) level = 'soon';
  else level = 'ok';
  return {
    id: s.entity_id,
    name: partName(s),
    remaining,
    unit,
    fraction,
    level,
    due: parseDue(a.due),
  };
}

/** Pick, convert and order the parts to show: most urgent first. */
export function selectParts(
  states: HAState[],
  opts: { entities?: string; entityFilter?: string; soonPercent?: number },
): Part[] {
  const soon = opts.soonPercent ?? 15;
  const wanted = (opts.entities ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  if (wanted.length) {
    const byId = new Map(states.map((s) => [s.entity_id, s]));
    return wanted
      .map((id) => byId.get(id))
      .filter((s): s is HAState => s != null)
      .map((s) => toPart(s, soon))
      .filter((p): p is Part => p != null);
  }
  const filter = (opts.entityFilter ?? '').trim().toLowerCase();
  return states
    .filter(isPartSensor)
    .filter((s) => !filter || s.entity_id.toLowerCase().includes(filter))
    .map((s) => toPart(s, soon))
    .filter((p): p is Part => p != null)
    .sort((x, y) =>
      LEVEL_RANK[y.level] - LEVEL_RANK[x.level]
      || (x.fraction ?? 1) - (y.fraction ?? 1)
      || x.name.localeCompare(y.name));
}

/** "42 h left", "3 runs left", "Replace now". */
export function remainingText(p: Part): string {
  if (p.remaining <= 0 || p.level === 'overdue') return 'Replace now';
  const n = p.remaining >= 10 ? Math.round(p.remaining) : Math.round(p.remaining * 10) / 10;
  const unit = shortUnit(p.unit, n);
  return unit ? `${n} ${unit} left` : `${n} left`;
}

/** "in 12 days", "today", "3 days ago". Null when there is no due date. */
export function dueText(p: Part, now: Date = new Date()): string | null {
  if (!p.due) return null;
  const day = 86_400_000;
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(p.due) - start(now)) / day);
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  if (days > 1) return `due in ${days} days`;
  return days === -1 ? 'due yesterday' : `due ${-days} days ago`;
}
