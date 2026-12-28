import { FarmsErrorCode, TasksErrorCode } from '@elevage/contracts';
import { DomainError, ForbiddenError } from '@elevage/common';

export class TaskNotFoundError extends DomainError { constructor() { super(TasksErrorCode.TaskNotFound, 'Tâche introuvable', 404); } }
export class TaskNotOpenError extends DomainError { constructor() { super(TasksErrorCode.TaskNotOpen, 'Cette tâche n\u2019est plus à faire', 409); } }
export class AssigneeNotInFarmError extends DomainError { constructor() { super(TasksErrorCode.AssigneeNotInFarm, 'Cette personne ne fait pas partie de la ferme', 422); } }
export class BatchNotInFarmError extends DomainError { constructor() { super(TasksErrorCode.BatchNotInFarm, 'Ce lot n\u2019appartient pas à la ferme', 422); } }
export class TaskNotAllowedError extends ForbiddenError { constructor() { super('Action réservée au propriétaire et aux superviseurs', TasksErrorCode.NotAllowed); } }
export class FarmNotFoundError extends DomainError { constructor() { super(FarmsErrorCode.FarmNotFound, 'Ferme introuvable', 404); } }
export class SubscriptionLockedError extends ForbiddenError { constructor(state: string) { super('Abonnement non actif : consultation seulement', FarmsErrorCode.SubscriptionLocked, { state }); } }
export class TaskProofRequiredError extends DomainError { constructor() { super(TasksErrorCode.ProofRequired, 'Une preuve est demandée : photo, mesure ou commentaire', 422); } }
export class TaskNotPendingError extends DomainError { constructor() { super(TasksErrorCode.NotPending, 'Cette tâche n\u2019attend aucune décision', 409); } }
