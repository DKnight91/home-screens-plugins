import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { TodoistTask } from '../todoist-utils';
import {
  forgetCompleted,
  getCompletedEntries,
  localDayKey,
  mergeCompletedToday,
  pruneCompletedEntries,
  recordCompleted,
  resetCompletedForTests,
  subscribeCompleted,
  type CompletedEntry,
} from '../completed-today';

// ── Helpers ──────────────────────────────────────────────────────────

function makeTask(overrides: Partial<TodoistTask> & { id: string }): TodoistTask {
  return {
    content: 'Task',
    description: '',
    priority: 1,
    due: null,
    labels: [],
    labelColors: {},
    projectId: 'proj1',
    projectName: 'Inbox',
    projectColor: '#808080',
    sectionName: '',
    parentId: null,
    order: 0,
    commentCount: 0,
    ...overrides,
  };
}

function due(date: string, datetime: string | null = null, isRecurring = false) {
  return { date, datetime, isRecurring };
}

/** Local noon, so `localDayKey` can't be pushed into a neighbouring day. */
function at(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

function entry(task: TodoistTask, day: string, completedAt = 0): CompletedEntry {
  return { task, completedAt, dayKey: day };
}

/**
 * The vitest environment is `node`, so there's no `window`. The store only ever
 * touches `window.localStorage` behind a `typeof window` guard — stub a minimal
 * Storage so the persistence path is actually exercised.
 */
function installFakeStorage(): Map<string, string> {
  const backing = new Map<string, string>();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => void backing.set(k, v),
      removeItem: (k: string) => void backing.delete(k),
    },
  };
  return backing;
}

// ── localDayKey ──────────────────────────────────────────────────────

describe('localDayKey', () => {
  it('formats the LOCAL calendar day, zero-padded', () => {
    expect(localDayKey(new Date(2026, 0, 5, 9, 30))).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30');
  });

  it('does not shift to UTC near midnight', () => {
    // 00:30 local on the 5th is still the 5th, even where UTC says the 4th.
    expect(localDayKey(new Date(2026, 5, 5, 0, 30))).toBe('2026-06-05');
    expect(localDayKey(new Date(2026, 5, 5, 23, 30))).toBe('2026-06-05');
  });
});

// ── mergeCompletedToday ──────────────────────────────────────────────

describe('mergeCompletedToday', () => {
  const now = at('2026-06-15');

  it('returns the live list untouched when nothing was completed', () => {
    const live = [makeTask({ id: '1' })];
    expect(mergeCompletedToday(live, [], now)).toBe(live);
  });

  it('keeps a recurring task on the day list once its due rolls forward', () => {
    // The core bug: Todoist advances the SAME id to tomorrow on close.
    const snapshot = makeTask({ id: '1', due: due('2026-06-15', null, true) });
    const advanced = makeTask({ id: '1', due: due('2026-06-16', null, true) });

    const merged = mergeCompletedToday([advanced], [entry(snapshot, '2026-06-15')], now);

    expect(merged).toHaveLength(1);
    expect(merged[0].completedToday).toBe(true);
    // Original due date retained so date grouping still files it under Today.
    expect(merged[0].due?.date).toBe('2026-06-15');
  });

  it('holds the completed row while Todoist has not processed the close yet', () => {
    // Refresh lands between tap and Todoist accepting: due is unchanged.
    const task = makeTask({ id: '1', due: due('2026-06-15') });

    const merged = mergeCompletedToday([task], [entry(task, '2026-06-15')], now);

    expect(merged[0].completedToday).toBe(true);
  });

  it('shows the live occurrence when the recurrence rolls to later the same day', () => {
    // "every 3 hours" — the next instance is genuinely outstanding today.
    const snapshot = makeTask({ id: '1', due: due('2026-06-15', '2026-06-15T09:00:00', true) });
    const nextToday = makeTask({ id: '1', due: due('2026-06-15', '2026-06-15T12:00:00', true) });

    const merged = mergeCompletedToday([nextToday], [entry(snapshot, '2026-06-15')], now);

    expect(merged[0].completedToday).toBeUndefined();
    expect(merged[0].due?.datetime).toBe('2026-06-15T12:00:00');
  });

  it('shows the live occurrence when a repeating task is still overdue', () => {
    const snapshot = makeTask({ id: '1', due: due('2026-06-10', null, true) });
    const stillBehind = makeTask({ id: '1', due: due('2026-06-13', null, true) });

    const merged = mergeCompletedToday([stillBehind], [entry(snapshot, '2026-06-15')], now);

    expect(merged[0].completedToday).toBeUndefined();
    expect(merged[0].due?.date).toBe('2026-06-13');
  });

  it('re-injects a one-off task Todoist has stopped returning', () => {
    const snapshot = makeTask({ id: '9', content: 'Post letter', due: due('2026-06-15') });
    const other = makeTask({ id: '1' });

    const merged = mergeCompletedToday([other], [entry(snapshot, '2026-06-15')], now);

    expect(merged.map((t) => t.id)).toEqual(['1', '9']);
    expect(merged[1].completedToday).toBe(true);
    expect(merged[1].content).toBe('Post letter');
  });

  it('orders re-injected rows by completion time', () => {
    const a = makeTask({ id: 'a' });
    const b = makeTask({ id: 'b' });
    const merged = mergeCompletedToday(
      [],
      [entry(b, '2026-06-15', 200), entry(a, '2026-06-15', 100)],
      now,
    );
    expect(merged.map((t) => t.id)).toEqual(['a', 'b']);
  });

  it('ignores entries from an earlier day so rows clear at midnight', () => {
    const snapshot = makeTask({ id: '1', due: due('2026-06-14', null, true) });
    const advanced = makeTask({ id: '1', due: due('2026-06-16', null, true) });

    const merged = mergeCompletedToday([advanced], [entry(snapshot, '2026-06-14')], now);

    expect(merged).toHaveLength(1);
    expect(merged[0].completedToday).toBeUndefined();
    expect(merged[0].due?.date).toBe('2026-06-16');
  });

  it('does not mutate the live task objects', () => {
    const advanced = makeTask({ id: '1', due: due('2026-06-16', null, true) });
    const snapshot = makeTask({ id: '1', due: due('2026-06-15', null, true) });

    mergeCompletedToday([advanced], [entry(snapshot, '2026-06-15')], now);

    expect(advanced.completedToday).toBeUndefined();
    expect(snapshot.completedToday).toBeUndefined();
  });

  it('treats a completed task with no due date as completed while it persists', () => {
    const task = makeTask({ id: '1', due: null });
    const merged = mergeCompletedToday([task], [entry(task, '2026-06-15')], now);
    expect(merged[0].completedToday).toBe(true);
  });
});

// ── Store ────────────────────────────────────────────────────────────

describe('completed-today store', () => {
  let backing: Map<string, string>;

  beforeEach(() => {
    backing = installFakeStorage();
    resetCompletedForTests();
  });

  afterEach(() => {
    resetCompletedForTests();
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('records a tap and persists it to storage', () => {
    recordCompleted(makeTask({ id: '1' }), at('2026-06-15'));

    expect(getCompletedEntries().map((e) => e.task.id)).toEqual(['1']);
    expect(backing.size).toBe(1);
  });

  it('survives a fresh mount by rehydrating from storage', () => {
    recordCompleted(makeTask({ id: '1', content: 'Water plants' }), at('2026-06-15'));

    // A screen rotation remounts the module: in-memory state is gone, storage isn't.
    resetCompletedForTests();

    const entries = getCompletedEntries();
    expect(entries.map((e) => e.task.id)).toEqual(['1']);
    expect(entries[0].task.content).toBe('Water plants');
    expect(entries[0].dayKey).toBe('2026-06-15');
  });

  it('replaces an existing entry for the same task', () => {
    recordCompleted(makeTask({ id: '1', content: 'first' }), at('2026-06-15'));
    recordCompleted(makeTask({ id: '1', content: 'second' }), at('2026-06-15'));

    const entries = getCompletedEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0].task.content).toBe('second');
  });

  it('drops entries from previous days on prune', () => {
    recordCompleted(makeTask({ id: 'old' }), at('2026-06-14'));
    recordCompleted(makeTask({ id: 'new' }), at('2026-06-15'));

    const kept = pruneCompletedEntries(at('2026-06-15'));

    expect(kept.map((e) => e.task.id)).toEqual(['new']);
    expect(getCompletedEntries().map((e) => e.task.id)).toEqual(['new']);
  });

  it('forgets a task when its close request fails', () => {
    recordCompleted(makeTask({ id: '1' }), at('2026-06-15'));
    forgetCompleted('1');
    expect(getCompletedEntries()).toHaveLength(0);
  });

  it('notifies subscribers so sibling instances stay in step', () => {
    let calls = 0;
    const unsubscribe = subscribeCompleted(() => { calls += 1; });

    recordCompleted(makeTask({ id: '1' }), at('2026-06-15'));
    expect(calls).toBe(1);

    forgetCompleted('1');
    expect(calls).toBe(2);

    unsubscribe();
    recordCompleted(makeTask({ id: '2' }), at('2026-06-15'));
    expect(calls).toBe(2);
  });

  it('starts empty on a corrupt or foreign storage payload', () => {
    backing.set('hs.todoist.completed-today.v1', '{ not json');
    expect(getCompletedEntries()).toEqual([]);

    resetCompletedForTests();
    backing.set('hs.todoist.completed-today.v1', JSON.stringify([{ nope: true }, 42]));
    expect(getCompletedEntries()).toEqual([]);
  });

  it('works with no window at all (server render)', () => {
    delete (globalThis as unknown as { window?: unknown }).window;
    resetCompletedForTests();
    expect(pruneCompletedEntries(at('2026-06-15'))).toEqual([]);
  });
});
