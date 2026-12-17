
import type { TodoistTask } from './todoist-utils';
import { PRIORITY_COLORS } from './todoist-utils';
import { useTranslate } from '@/i18n';

/**
 * The tap target that closes a task, plus its completed state. Shared by the
 * list/focus rows (22px) and the board cards (18px) so both surfaces render
 * completion identically.
 *
 * Renders in one of three states:
 * - completed today — a filled check, not tappable
 * - tappable — a priority-colored ring
 * - read-only — the plain priority bar (module's `allowComplete` is off)
 */
export default function CompleteToggle({
  task,
  size,
  onComplete,
}: {
  task: TodoistTask;
  size: number;
  onComplete?: (task: TodoistTask) => void;
}) {
  const tr = useTranslate('modules');
  const priorityColor = PRIORITY_COLORS[task.priority];
  // P4 has no color of its own; give the ring a visible neutral edge.
  const ringColor = priorityColor === 'transparent' ? 'rgba(255,255,255,0.4)' : priorityColor;

  if (task.completedToday) {
    return (
      <div
        className="rounded-full shrink-0 mt-0.5 flex items-center justify-center"
        style={{ width: size, height: size, backgroundColor: ringColor }}
        aria-label={tr('todoist.completedAriaLabel', { content: task.content })}
      >
        <svg
          width={Math.round(size * 0.55)}
          height={Math.round(size * 0.55)}
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M3 8.5L6.5 12L13 4.5"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (onComplete) {
    return (
      <button
        type="button"
        onClick={() => onComplete(task)}
        className="rounded-full shrink-0 mt-0.5 transition-colors hover:bg-white/10 active:bg-white/20"
        style={{
          width: size,
          height: size,
          borderWidth: 2,
          borderStyle: 'solid',
          borderColor: ringColor,
          backgroundColor: 'transparent',
        }}
        aria-label={tr('todoist.completeAriaLabel', { content: task.content })}
      />
    );
  }

  return (
    <div
      className="w-[3px] self-stretch rounded-full shrink-0 mt-0.5"
      style={{ backgroundColor: priorityColor, minHeight: Math.round(size * 0.75) }}
    />
  );
}
