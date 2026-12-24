import type { Session } from '../session.entity';

export abstract class SessionRepository {
  abstract create(session: Session): Promise<void>;
  abstract findByTokenHash(hash: string): Promise<Session | null>;
  /** Révoque l'ancienne session et crée la nouvelle en une seule opération. */
  abstract rotate(oldId: string, next: Session, now: Date): Promise<void>;
  abstract revoke(id: string, now: Date): Promise<void>;
  abstract revokeFamily(familyId: string, now: Date): Promise<void>;
  /** `exceptSessionId` : garder la session courante (changement de code). */
  abstract revokeAllForUser(userId: string, now: Date, exceptSessionId?: string): Promise<number>;
  abstract isActive(id: string, now: Date): Promise<boolean>;
}
