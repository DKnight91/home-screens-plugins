// Types copied from Home Screens v1.7.1 src/types/config.ts (MIT).
export interface ModuleStyle {
  opacity: number;
  borderRadius: number;
  padding: number;
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  fontSize: number;
  backdropBlur: number;
  borderWidth: number;
  borderColor: string;
  shadowSize: number;
}
export type TodoistViewMode = 'list' | 'board' | 'focus';
export type TodoistGroupBy = 'none' | 'project' | 'priority' | 'date' | 'label';
export type TodoistSortBy = 'default' | 'priority' | 'due_date' | 'alphabetical';

export interface TodoistConfig {
  viewMode: TodoistViewMode;
  groupBy: TodoistGroupBy;
  sortBy: TodoistSortBy;
  projectFilter: string;
  labelFilter: string;
  showNoDueDate: boolean;
  showSubtasks: boolean;
  showLabels: boolean;
  showProject: boolean;
  showDescription: boolean;
  maxTasks: number;
  refreshIntervalMs: number;
  title: string;
  // When true, tapping a task on a touchscreen closes it via Todoist's API.
  allowComplete?: boolean;
}

// Garbage day module config
export type GarbageFrequency = 'weekly' | 'biweekly';

export interface GarbageDayConfig {
  trashDay: number;            // 0=Sun, 1=Mon, ..., 6=Sat, -1=disabled
  trashFrequency: GarbageFrequency;
  trashStartDate: string;      // ISO date anchor for biweekly calculation
  trashColor: string;
  recyclingDay: number;
  recyclingFrequency: GarbageFrequency;
  recyclingStartDate: string;
  recyclingColor: string;
  customDay: number;
  customFrequency: GarbageFrequency;
  customStartDate: string;
  customColor: string;
  customLabel: string;
  highlightMode: 'day-of' | 'day-before';
  /** Plugin addition: background and border colour of the highlighted (collection) row. */
  highlightColor?: string;
}
