/** Indicateurs de la plateforme : chaque indicateur regroupe des types d'événements. */
export const PlatformKpi = {
  registrations: ['auth.user.registered'],
  farmsCreated: ['farms.farm.created'],
  batchesStarted: ['farms.batch.started'],
  tasksCreated: ['tasks.task.created'],
  tasksCompleted: ['tasks.task.completed'],
  incidentsReported: ['health.incident.reported'],
  paymentsSubmitted: ['billing.payment.submitted'],
  paymentsVerified: ['billing.payment.verified'],
  guidesPublished: ['content.guide.published'],
} as const;
export type PlatformKpiName = keyof typeof PlatformKpi;
