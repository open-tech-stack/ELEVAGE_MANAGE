import { NotificationsErrorCode } from '@elevage/contracts';
import { DomainError } from '@elevage/common';

export class NotificationNotFoundError extends DomainError { constructor() { super(NotificationsErrorCode.NotificationNotFound, 'Notification introuvable', 404); } }
export class AnnouncementNotFoundError extends DomainError { constructor() { super(NotificationsErrorCode.AnnouncementNotFound, 'Annonce introuvable', 404); } }
