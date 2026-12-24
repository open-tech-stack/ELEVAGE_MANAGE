import type { MemberRole } from '@elevage/contracts';
import type { Batch } from '../batch.entity';
import type { Farm } from '../farm.entity';
import type { Member } from '../member.entity';

export abstract class FarmRepository {
  abstract find(id: string): Promise<Farm | null>;
  abstract listOwned(ownerId: string): Promise<Farm[]>;
  abstract listByIds(ids: string[]): Promise<Farm[]>;
  abstract countOwned(ownerId: string): Promise<number>;
  abstract save(farm: Farm): Promise<void>;
  /** Supprime la ferme et, en cascade, son équipe et ses lots. */
  abstract delete(farm: Farm): Promise<void>;
}

export abstract class MemberRepository {
  abstract find(id: string): Promise<Member | null>;
  abstract findInFarm(farmId: string, userId: string): Promise<Member | null>;
  abstract listByFarm(farmId: string): Promise<Member[]>;
  /** Appartenances d'un utilisateur (fermes où il travaille, sans être propriétaire). */
  abstract listByUser(userId: string): Promise<Member[]>;
  abstract countByOwnerAndRole(ownerId: string, role: MemberRole): Promise<number>;
  abstract save(member: Member): Promise<void>;
  abstract delete(member: Member): Promise<void>;
}

export abstract class BatchRepository {
  abstract find(id: string): Promise<Batch | null>;
  abstract listByFarm(farmId: string, opts?: { status?: string }): Promise<Batch[]>;
  abstract countActiveByOwner(ownerId: string): Promise<number>;
  abstract countActiveByFarm(farmId: string): Promise<number>;
  abstract save(batch: Batch): Promise<void>;
  abstract delete(batch: Batch): Promise<void>;
}
