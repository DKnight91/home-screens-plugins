
import type { TodoistTask } from './todoist-utils';
import { daysBetween } from './todoist-utils';

/**
 * "Completed today" overlay for the Todoist module.
 *
 * Todoist's close endpoint gives us no way to ask "what did I finish today?":
 * a non-recurring task simply stops being returned, and a recurring one comes
 * back with the SAME id and its due date rolled forward. Either way the row
 * would vanish from the day's list the moment the next refresh lands, and a
 * plain in-component `Set` can't help — `ScreenRotator` mounts only the
 * current screen, so module state dies on every screen rotation.
 *
 * So each tap snapshots the task as it looked at completion time and stores it
 * under the local calendar day. The snapshot keeps the row on the day's list,
 * struck through, until local midnight; Todoist itself is still the source of
 * truth for what's actually done.
 *
 * Scope is the browser tab's origin (localStorage), shared by every Todoist
 * module instance on the display. A second display keeps its own overlay.
 */

const STORAGE_KEY = 'hs.todoist.completed-today.v1';

/** Hard cap so a runaway writer can't grow the entry past the quota. */
const MAX_ENTRIES = 200;

export interface CompletedEntry {
  /** The task exactly as it looked when the user tapped it. */
  task: TodoistTask;
  /** Epoch ms of the tap, for stable ordering. */
  completedAt: number;
  /** Local calendar day of the tap (`YYYY-MM-DD`) — the expiry key. */
  dayKey: string;
}

/** Local-time `YYYY-MM-DD`. Not `toISOString()`, which would shift to UTC. */
export function localDayKey(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

// ─── Store ───

let entries: CompletedEntry[] | null = null;
const listeners = new Set<() => void>();

function isEntry(v: unknown): v is CompletedEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.dayKey === 'string' &&
    typeof e.completedAt === 'number' &&
    !!e.task &&
    typeof e.task === 'object' &&
    typeof (e.task as Record<string, unknown>).id === 'string'
  );
}

/** Hydrate from localStorage once per tab. Unreadable storage yields `[]`. */
function read(): CompletedEntry[] {
  if (entries) return entries;
  entries = [];
  if (typeof window === 'undefined') return entries;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) entries = parsed.filter(isEntry);
    }
  } catch {
    // Corrupt payload or storage disabled — start empty rather than throw.
  }
  return entries;
}

function write(next: CompletedEntry[]): void {
  entries = next.slice(-MAX_ENTRIES);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // Quota or private-mode failure: the in-memory copy still drives this
      // mount, it just won't survive a reload.
    }
  }
  for (const fn of listeners) fn();
}

/** Current entries. Never mutate the returned array. */
export function getCompletedEntries(): readonly CompletedEntry[] {
  return read();
}

/**
 * Drop entries from previous days and return what's left. Called on mount so a
 * display that ran overnight starts the new day clean.
 */
export function pruneCompletedEntries(now: Date): readonly CompletedEntry[] {
  const today = localDayKey(now);
  const current = read();
  const kept = current.filter((e) => e.dayKey === today);
  if (kept.length !== current.length) write(kept);
  return kept;
}

/** Record a tap. Replaces any existing entry for the same task. */
export function recordCompleted(task: TodoistTask, now: Date): void {
  const today = localDayKey(now);
  const kept = read().filter((e) => e.dayKey === today && e.task.id !== task.id);
  write([...kept, { task, completedAt: now.getTime(), dayKey: today }]);
}

/** Undo a recorded tap (the close request failed). */
export function forgetCompleted(taskId: string): void {
  const current = read();
  const kept = current.filter((e) => e.task.id !== taskId);
  if (kept.length !== current.length) write(kept);
}

/**
 * Subscribe to overlay changes so sibling Todoist instances on the same screen
 * stay in step after a tap.
 */
export function subscribeCompleted(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * @internal test helper — drops the in-memory cache, leaving storage alone, so
 * a test can simulate the remount that a screen rotation forces.
 */
export function resetCompletedForTests(): void {
  entries = null;
}

// ─── Merge ───

function sameDue(a: TodoistTask['due'], b: TodoistTask['due']): boolean {
  if (!a || !b) return a === b;
  return a.date === b.date && a.datetime === b.datetime;
}

/** Whole-day offset of a due date from `now`; 0 when there is no due date. */
function dueDayOffset(due: TodoistTask['due'], now: Date): number {
  if (!due) return 0;
  return daysBetween(new Date(due.datetime ?? due.date + 'T23:59:59'), now);
}

/**
 * Fold today's completion snapshots into the live task list, tagging the
 * resulting rows with `completedToday` so every view can strike them through.
 *
 * Per matching live task:
 * - due unchanged from the snapshot — Todoist hasn't processed the close yet;
 *   show the snapshot so the row doesn't flicker back to unchecked.
 * - due rolled to a later day — the recurrence moved on; hold today's
 *   completed row and hide the future occurrence until midnight.
 * - due changed but still today or overdue — a genuinely outstanding
 *   occurrence (`every 3 hours`, or a repeating task still behind); show it
 *   live and unchecked.
 *
 * Snapshots with no matching live task (ordinary non-recurring closes) are
 * appended, keeping their original due date so date grouping still files them
 * under today.
 */
export function mergeCompletedToday(
  liveTasks: TodoistTask[],
  completed: readonly CompletedEntry[],
  now: Date,
): TodoistTask[] {
  const today = localDayKey(now);
  const pending = new Map<string, CompletedEntry>();
  for (const e of completed) {
    if (e.dayKey === today) pending.set(e.task.id, e);
  }
  if (pending.size === 0) return liveTasks;

  const merged = liveTasks.map((live) => {
    const entry = pending.get(live.id);
    if (!entry) return live;
    pending.delete(live.id);
    if (sameDue(live.due, entry.task.due) || dueDayOffset(live.due, now) > 0) {
      return { ...entry.task, completedToday: true };
    }
    return live;
  });

  if (pending.size === 0) return merged;
  const orphans = [...pending.values()]
    .sort((a, b) => a.completedAt - b.completedAt)
    .map((e) => ({ ...e.task, completedToday: true }));
  return [...merged, ...orphans];
}
