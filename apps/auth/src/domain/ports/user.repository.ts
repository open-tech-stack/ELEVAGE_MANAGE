import type { Page, PlatformRole, UserStatus } from '@elevage/contracts';
import type { User } from '../user.entity';

export interface UserFilter { q?: string; status?: UserStatus; suspicious?: boolean; platformRole?: PlatformRole; staffOnly?: boolean }
export interface PageRequest { page: number; pageSize: number }

export abstract class UserRepository {
  abstract findById(id: string): Promise<User | null>;
  abstract findByPhone(phone: string): Promise<User | null>;
  abstract existsPlatformStaff(): Promise<boolean>;
  abstract search(filter: UserFilter, page: PageRequest): Promise<Page<User>>;
  /** Enregistre le compte et, dans la même transaction, les événements qu'il a produits. */
  abstract save(user: User): Promise<void>;
}
