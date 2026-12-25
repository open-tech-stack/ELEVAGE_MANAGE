export const TaskCategory = {
  Feeding: 'FEEDING', Watering: 'WATERING', Cleaning: 'CLEANING', HealthCheck: 'HEALTH_CHECK', WaterQuality: 'WATER_QUALITY',
  Weighing: 'WEIGHING', Vaccination: 'VACCINATION', RecordKeeping: 'RECORD_KEEPING', Maintenance: 'MAINTENANCE', Other: 'OTHER',
} as const;
export type TaskCategory = (typeof TaskCategory)[keyof typeof TaskCategory];

export const TaskPriority = { Low: 'LOW', Normal: 'NORMAL', High: 'HIGH' } as const;
export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

export const TaskStatus = { Todo: 'TODO', Done: 'DONE', Cancelled: 'CANCELLED' } as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

/** Répétition : à la fin d'une tâche répétée, la suivante est créée automatiquement. */
export const TaskRecurrence = { None: 'NONE', Daily: 'DAILY', Weekly: 'WEEKLY' } as const;
export type TaskRecurrence = (typeof TaskRecurrence)[keyof typeof TaskRecurrence];

export const TaskEvents = {
  Created: 'tasks.task.created',
  Updated: 'tasks.task.updated',
  Assigned: 'tasks.task.assigned',
  Completed: 'tasks.task.completed',
  Cancelled: 'tasks.task.cancelled',
  Deleted: 'tasks.task.deleted',
} as const;
