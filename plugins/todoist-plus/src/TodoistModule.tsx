
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TodoistConfig, ModuleStyle } from '@/types/config';
import ModuleWrapper from '@/components/ModuleWrapper';
import { moduleGate } from '@/components/ModuleStates';
import { useFetchData } from '@/hooks/useFetchData';
import { useOptimisticMutation } from '@/hooks/useOptimisticMutation';
import { TEXT_OPACITY, DIVIDER } from '@/lib/constants';
import { MetadataText } from '@/components/shared/MetadataText';
import { todoistUrl, FETCH_KEY_REGISTRY } from '@/lib/fetch-keys';
import { displayFetch } from '@/lib/display-fetch';
import { displayCache } from '@/lib/display-cache';
import type { TodoistData, TodoistTask } from './todoist/todoist-utils';
import { filterTasks, sortTasks } from './todoist/todoist-utils';
import {
  forgetCompleted,
  getCompletedEntries,
  mergeCompletedToday,
  pruneCompletedEntries,
  recordCompleted,
  subscribeCompleted,
  type CompletedEntry,
} from './todoist/completed-today';
import ListView from './todoist/ListView';
import BoardView from './todoist/BoardView';
import FocusView from './todoist/FocusView';
import { useTranslate } from '@/i18n';
import { logger } from '@/lib/logger';

const log = logger('todoist');

interface TodoistModuleProps {
  config: TodoistConfig;
  style: ModuleStyle;
}

const DEFAULT_REFRESH_MS = FETCH_KEY_REGISTRY['todoist']?.ttlMs ?? 60_000;

export default function TodoistModule({ config, style }: TodoistModuleProps) {
  const t = useTranslate('modules');
  const [data, error] = useFetchData<TodoistData>(todoistUrl(), config.refreshIntervalMs ?? DEFAULT_REFRESH_MS);

  // Tasks closed earlier today. Kept in localStorage (see `completed-today.ts`)
  // rather than plain state: `ScreenRotator` mounts only the current screen, so
  // component state wouldn't survive a single screen rotation.
  const [completed, setCompleted] = useState<readonly CompletedEntry[]>(
    () => pruneCompletedEntries(new Date()),
  );

  // Sibling Todoist instances on the same screen share the overlay.
  useEffect(() => subscribeCompleted(() => setCompleted(getCompletedEntries())), []);

  // Expire yesterday's entries once the display crosses local midnight. `data`
  // ticks every refresh interval, which is a fine granularity for a day roll.
  useEffect(() => {
    setCompleted(pruneCompletedEntries(new Date()));
  }, [data]);

  const { run: runComplete } = useOptimisticMutation();

  const handleComplete = useCallback((task: TodoistTask) => {
    void runComplete(task.id, {
      // Snapshot the task as it looks now: Todoist either stops returning it
      // (one-off) or rolls its due date forward (recurring), and neither can
      // reconstruct the row we want to keep showing for the rest of the day.
      apply: () => recordCompleted(task, new Date()),
      request: async () => {
        const res = await displayFetch('/api/todoist/close', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ taskId: task.id }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        // Bust the client-side cache so screen rotations within the 5-minute
        // refresh window don't re-show the closed task from a stale mount.
        // The server cache is already cleared by the POST handler.
        displayCache.invalidate(todoistUrl());
      },
      rollback: (err) => {
        log.error('Todoist close failed:', err);
        forgetCompleted(task.id);
      },
    });
  }, [runComplete]);

  const allowComplete = config.allowComplete === true;
  const onComplete = allowComplete ? handleComplete : undefined;

  const title = config.title || 'Todoist';
  const viewMode = config.viewMode ?? 'list';
  // Stabilize `now` so useMemo deps in child views don't bust on every render.
  // Recompute only when fresh data arrives from the API.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed to data, not time; re-snapshot `now` only when fresh API data arrives
  const now = useMemo(() => new Date(), [data]);

  const { tasks, filteredAll, totalCount } = useMemo(() => {
    if (!data?.tasks) return { tasks: [] as TodoistData['tasks'], filteredAll: [] as TodoistData['tasks'], totalCount: 0 };
    const withCompleted = mergeCompletedToday(data.tasks, completed, now);
    const filtered = filterTasks(withCompleted, config);
    const sorted = sortTasks(filtered, config.sortBy);
    const limited = sorted.slice(0, config.maxTasks ?? 30);
    // The header count is what's left to do, so completed rows don't inflate it.
    const remaining = filtered.reduce((n, t) => (t.completedToday ? n : n + 1), 0);
    return { tasks: limited, filteredAll: filtered, totalCount: remaining };
  }, [data, config, completed, now]);

  const gate = moduleGate({ style, data, error, loadingMessage: t('todoist.loading') });
  if (gate) return gate;

  return (
    <ModuleWrapper style={style}>
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-semibold" style={{ fontSize: '1.1em' }}>
            {title}
          </h2>
          <MetadataText size="xs">
            {t('todoist.taskCount', { count: totalCount })}
          </MetadataText>
        </div>

        {/* Subtle divider under header */}
        {viewMode !== 'focus' && (
          <div className="mb-3">
            <div className="w-full h-px" style={{ backgroundColor: DIVIDER.default }} />
          </div>
        )}

        {/* Content */}
        {tasks.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <span className="block" style={{ fontSize: '2em', opacity: TEXT_OPACITY.tertiary }}>
                ✓
              </span>
              <p className="mt-1" style={{ fontSize: '0.8em', opacity: TEXT_OPACITY.tertiary }}>
                {t('todoist.empty')}
              </p>
            </div>
          </div>
        ) : viewMode === 'board' ? (
          <BoardView tasks={tasks} config={config} now={now} onComplete={onComplete} />
        ) : viewMode === 'focus' ? (
          <FocusView allTasks={filteredAll} config={config} now={now} onComplete={onComplete} />
        ) : (
          <ListView tasks={tasks} config={config} now={now} onComplete={onComplete} />
        )}
      </div>
    </ModuleWrapper>
  );
}
