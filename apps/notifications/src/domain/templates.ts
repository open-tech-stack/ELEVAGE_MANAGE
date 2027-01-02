import { BillingEvents, FarmEvents, FinanceEvents, HealthEvents, NotificationKind, TaskEvents, type DomainEvent } from '@elevage/contracts';
import type { NotificationDraft } from './notification.entity';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const managersOf = (p: Record<string, unknown>, actorId: string | null | undefined): string[] => {
  const ids = Array.isArray(p.managerIds) ? p.managerIds.filter((x): x is string => typeof x === 'string') : p.ownerId ? [str(p.ownerId)] : [];
  return [...new Set(ids)].filter((id) => id !== actorId);
};
const day = (iso: string): string => iso.slice(0, 10);

/**
 * Transforme un événement du système en messages pour les personnes concernées.
 * Pur et sans accès à la base : facile à tester et à étendre (un événement de plus = un `case`).
 * Aucun montant ni donnée de paie n'est repris dans les messages.
 */
export function draftsFor(event: DomainEvent): NotificationDraft[] {
  const p = event.payload as Record<string, unknown>;
  switch (event.type) {
    case BillingEvents.PaymentVerified:
      return p.ownerId ? [{ userId: str(p.ownerId), kind: NotificationKind.PaymentVerified, title: 'Paiement confirmé', body: 'Votre paiement a été vérifié : votre abonnement est actif.', data: { paymentId: p.paymentId, planId: p.planId }, sms: 'Élevage Manager : paiement confirmé, votre abonnement est actif.' }] : [];
    case BillingEvents.PaymentRejected:
      return p.ownerId ? [{ userId: str(p.ownerId), kind: NotificationKind.PaymentRejected, title: 'Paiement non confirmé', body: `Votre déclaration n\u2019a pas pu être confirmée : ${str(p.reason) || 'motif non précisé'}. Vous pouvez la corriger.`, data: { paymentId: p.paymentId }, sms: 'Élevage Manager : votre paiement n\u2019a pas pu être confirmé. Ouvrez l\u2019application pour corriger votre déclaration.' }] : [];
    case BillingEvents.SubscriptionExpiring: {
      const days = Number(p.daysLeft); const when = Number.isFinite(days) ? `dans ${days} jour${days > 1 ? 's' : ''}` : 'bientôt';
      return p.ownerId ? [{ userId: str(p.ownerId), kind: NotificationKind.SubscriptionExpiring, title: 'Abonnement bientôt expiré', body: `Votre abonnement expire ${when} (${day(str(p.endsAt))}). Renouvelez-le pour garder l\u2019accès complet.`, data: { endsAt: p.endsAt, daysLeft: p.daysLeft }, sms: `Élevage Manager : votre abonnement expire ${when}. Renouvelez-le pour garder l\u2019accès complet.` }] : [];
    }
    case BillingEvents.SubscriptionExpired:
      return p.ownerId ? [{ userId: str(p.ownerId), kind: NotificationKind.SubscriptionExpired, title: 'Abonnement expiré', body: 'Votre abonnement a expiré : vos fermes sont en lecture seule. Renouvelez-le pour reprendre la saisie.', data: { endsAt: p.endsAt }, sms: 'Élevage Manager : votre abonnement a expiré, vos fermes sont en lecture seule. Renouvelez-le pour reprendre.' }] : [];
    case TaskEvents.Assigned:
      return p.assigneeId && p.assigneeId !== event.actorId ? [{ userId: str(p.assigneeId), kind: NotificationKind.TaskAssigned, title: 'Nouvelle tâche', body: `${str(p.title)} : à faire avant le ${day(str(p.dueAt))}.`, data: { taskId: p.taskId, farmId: p.farmId, title: str(p.title) } }] : [];
    // Propriétaire et superviseurs actifs : tous ceux qui peuvent valider.
    case TaskEvents.Submitted:
      return managersOf(p, event.actorId).map((userId) => ({ userId, kind: NotificationKind.TaskSubmitted, title: 'Tâche à valider', body: `${str(p.title)} attend votre validation.`, data: { taskId: p.taskId, farmId: p.farmId } }));
    case TaskEvents.PostponeRequested:
      return managersOf(p, event.actorId).map((userId) => ({ userId, kind: NotificationKind.TaskSubmitted, title: 'Report demandé', body: `${str(p.title)} : ${str(p.reason)}`, data: { taskId: p.taskId, farmId: p.farmId } }));
    case TaskEvents.Rejected:
      return p.assigneeId && p.assigneeId !== event.actorId ? [{ userId: str(p.assigneeId), kind: NotificationKind.TaskReviewed, title: 'Tâche à refaire', body: `${str(p.title)} : ${str(p.comment)}`, data: { taskId: p.taskId, farmId: p.farmId } }] : [];
    case TaskEvents.PostponeDecided:
      return p.assigneeId && p.assigneeId !== event.actorId ? [{ userId: str(p.assigneeId), kind: NotificationKind.TaskReviewed, title: p.approved ? 'Report accepté' : 'Report refusé', body: `${str(p.title)} : ${p.approved ? 'nouvelle échéance le ' + day(str(p.dueAt)) : 'gardez l\u2019échéance prévue'}.`, data: { taskId: p.taskId, farmId: p.farmId } }] : [];
    case HealthEvents.IncidentReported:
      return p.severity === 'HIGH' && p.ownerId && p.ownerId !== event.actorId ? [{ userId: str(p.ownerId), kind: NotificationKind.IncidentHigh, title: 'Incident grave signalé', body: 'Un incident de gravité élevée a été signalé dans votre ferme. Consultez le carnet de santé.', data: { incidentId: p.incidentId, farmId: p.farmId, batchId: p.batchId } }] : [];
    case FarmEvents.MemberAdded:
      return p.userId ? [{ userId: str(p.userId), kind: NotificationKind.AddedToFarm, title: 'Vous avez rejoint une ferme', body: 'Vous avez été ajouté à une ferme. Ouvrez l\u2019application pour voir vos tâches.', data: { farmId: p.farmId, role: p.role } }] : [];
    // Aucun montant dans ces messages : les chiffres restent dans le service finance.
    case FinanceEvents.ExpenseSubmitted:
      return p.ownerId && p.ownerId !== event.actorId ? [{ userId: str(p.ownerId), kind: NotificationKind.ExpenseToReview, title: 'Dépense à valider', body: 'Un superviseur a proposé une dépense : validez-la ou rejetez-la.', data: { expenseId: p.expenseId, farmId: p.farmId } }] : [];
    case FinanceEvents.ExpenseReviewed:
      return p.recordedBy && p.recordedBy !== event.actorId ? [{ userId: str(p.recordedBy), kind: NotificationKind.ExpenseReviewed, title: p.decision === 'approve' ? 'Dépense validée' : 'Dépense rejetée', body: `Le propriétaire a ${p.decision === 'approve' ? 'validé' : 'rejeté'} votre dépense.`, data: { expenseId: p.expenseId, farmId: p.farmId } }] : [];
    case FinanceEvents.PayrollPaid:
      return p.memberUserId && p.memberUserId !== event.actorId ? [{ userId: str(p.memberUserId), kind: NotificationKind.PayrollPaid, title: 'Salaire payé', body: `Votre salaire de ${str(p.month)} a été marqué comme payé.`, data: { payrollId: p.payrollId, farmId: p.farmId, month: p.month } }] : [];
    default:
      return [];
  }
}

export const HANDLED_EVENTS: readonly string[] = [
  BillingEvents.PaymentVerified, BillingEvents.PaymentRejected, BillingEvents.SubscriptionExpiring, BillingEvents.SubscriptionExpired, TaskEvents.Assigned, TaskEvents.Submitted, TaskEvents.PostponeRequested, TaskEvents.Rejected, TaskEvents.PostponeDecided, HealthEvents.IncidentReported, FarmEvents.MemberAdded, FinanceEvents.ExpenseSubmitted, FinanceEvents.ExpenseReviewed, FinanceEvents.PayrollPaid,
];
