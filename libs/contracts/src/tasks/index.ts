export const TaskCategory = {
  Feeding: 'FEEDING', Watering: 'WATERING', Cleaning: 'CLEANING', HealthCheck: 'HEALTH_CHECK', WaterQuality: 'WATER_QUALITY',
  Weighing: 'WEIGHING', Vaccination: 'VACCINATION', RecordKeeping: 'RECORD_KEEPING', Maintenance: 'MAINTENANCE', Other: 'OTHER',
} as const;
export type TaskCategory = (typeof TaskCategory)[keyof typeof TaskCategory];

export const TaskPriority = { Low: 'LOW', Normal: 'NORMAL', High: 'HIGH' } as const;
export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

/**
 * TODO / REJECTED : à faire (REJECTED = à refaire après refus du responsable).
 * SUBMITTED : envoyée par un agent, en attente de validation. POSTPONE_REQUESTED : report demandé.
 */
export const TaskStatus = { Todo: 'TODO', Submitted: 'SUBMITTED', Rejected: 'REJECTED', PostponeRequested: 'POSTPONE_REQUESTED', Done: 'DONE', Cancelled: 'CANCELLED' } as const;
export type TaskStatus = (typeof TaskStatus)[keyof typeof TaskStatus];

/** Répétition : à la fin d'une tâche répétée, la suivante est créée automatiquement. */
export const TaskRecurrence = { None: 'NONE', Daily: 'DAILY', Weekly: 'WEEKLY' } as const;
export type TaskRecurrence = (typeof TaskRecurrence)[keyof typeof TaskRecurrence];

export const TaskEvents = {
  Created: 'tasks.task.created',
  Updated: 'tasks.task.updated',
  Assigned: 'tasks.task.assigned',
  Completed: 'tasks.task.completed',
  Submitted: 'tasks.task.submitted',
  Rejected: 'tasks.task.rejected',
  PostponeRequested: 'tasks.task.postpone_requested',
  PostponeDecided: 'tasks.task.postpone_decided',
  Cancelled: 'tasks.task.cancelled',
  Deleted: 'tasks.task.deleted',
} as const;

/** Mesures et remarques jointes par l'agent quand il envoie une tâche. */
export interface TaskProof { note?: string; photo?: string; count?: number; kg?: number; totalKg?: number; temp?: number; ph?: number; o2?: number }
