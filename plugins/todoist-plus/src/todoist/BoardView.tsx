
import { useMemo } from 'react';
import type { TodoistConfig, TodoistGroupBy } from '@/types/config';
import type { TodoistTask } from './todoist-utils';
import {
  daysBetween,
  formatDueDate,
  groupTasks,
} from './todoist-utils';
import CompleteToggle from './CompleteToggle';
import { TEXT_OPACITY } from '@/lib/constants';
import { useTranslate, useFormattingLocale } from '@/i18n';

export default function BoardView({
  tasks,
  config,
  now,
  onComplete,
}: {
  tasks: TodoistTask[];
  config: TodoistConfig;
  now: Date;
  onComplete?: (task: TodoistTask) => void;
}) {
  const tr = useTranslate('modules');
  const locale = useFormattingLocale();
  const groupBy = config.groupBy === 'none' ? 'project' : config.groupBy;
  const allGroups = useMemo(
    () => groupTasks(tasks, groupBy as TodoistGroupBy, now, tr),
    [tasks, groupBy, now, tr],
  );
  // Cap at 3 columns to avoid broken multi-row layouts in fixed-height widget
  const groups = allGroups.slice(0, 3);

  return (
    <div
      className="grid gap-2 h-full overflow-hidden"
      style={{
        gridTemplateColumns: `repeat(${groups.length}, 1fr)`,
      }}
    >
      {groups.map((group) => (
        <div
          key={group.key}
          className="flex flex-col rounded-lg overflow-hidden"
          style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}
        >
          {/* Column header */}
          <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-white/[0.06]">
            {group.color && group.color !== 'transparent' && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: group.color }}
              />
            )}
            <span
              className="font-semibold truncate"
              style={{ fontSize: '0.75em' }}
            >
              {group.label}
            </span>
            <span
              className="shrink-0"
              style={{ fontSize: '0.65em', opacity: TEXT_OPACITY.tertiary }}
            >
              {/* Remaining, not total — matches the module header count. */}
              {group.tasks.reduce((n, t) => (t.completedToday ? n : n + 1), 0)}
            </span>
          </div>

          {/* Task cards */}
          <div className="flex flex-col gap-1 p-1.5 overflow-hidden flex-1">
            {group.tasks.map((t) => {
              const dueInfo = formatDueDate(t.due, now, tr, locale);
              const isCompleted = t.completedToday === true;
              const isOverdue = t.due
                ? daysBetween(
                    new Date(t.due.datetime ?? t.due.date + 'T23:59:59'),
                    now,
                  ) < 0
                : false;
              return (
                <div
                  key={t.id}
                  className="flex items-start gap-1.5 rounded-md px-2 py-1.5"
                  style={{
                    backgroundColor: isOverdue && !isCompleted
                      ? 'rgba(239, 68, 68, 0.08)'
                      : 'rgba(255,255,255,0.05)',
                    opacity: isCompleted ? 0.55 : 1,
                  }}
                >
                  <CompleteToggle task={t} size={18} onComplete={onComplete} />
                  <div className="flex-1 min-w-0">
                    <p
                      className="leading-tight font-medium truncate"
                      style={{
                        fontSize: '0.75em',
                        textDecoration: isCompleted ? 'line-through' : 'none',
                      }}
                    >
                      {t.content}
                    </p>
                    {dueInfo.text && (
                      <span
                        className="mt-0.5 block"
                        style={{
                          fontSize: '0.6em',
                          color: dueInfo.color,
                          opacity: TEXT_OPACITY.secondary,
                        }}
                      >
                        {dueInfo.text}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
