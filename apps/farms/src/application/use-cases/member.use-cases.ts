import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import type { MemberRole, SalaryPeriod, Species } from '@elevage/contracts';
import { MemberAlreadyInFarmError, MemberNotFoundError, OwnerCannotBeMemberError } from '../../domain/errors';
import { Member } from '../../domain/member.entity';
import { AccountsPort } from '../../domain/ports/peers';
import { MemberRepository } from '../../domain/ports/repositories';
import { FarmsMapper } from '../mappers';
import { FarmAccess } from '../services/farm-access.service';
import { AddedMemberView, MemberView } from '../views';

export interface AddMemberCommand {
  ownerId: string; farmId: string; name: string; phone: string; role: MemberRole; scopeSpecies?: Species[]; scopeBatchIds?: string[];
  remuneration: { amount: number; period: SalaryPeriod };
}

/**
 * Le propriétaire ajoute un superviseur ou un agent avec sa rémunération.
 * Les limites de la formule se comptent sur toutes ses fermes ; le compte est créé par le service auth (code remis une seule fois).
 */
@Injectable()
export class AddMemberUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository, private readonly accounts: AccountsPort, private readonly ids: IdGenerator, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}

  async execute(c: AddMemberCommand): Promise<AddedMemberView> {
    const farm = await this.access.ownedFarm(c.farmId, c.ownerId);
    const ent = await this.access.writable(c.ownerId);
    const [resource, limit] = c.role === 'SUPERVISOR' ? (['superviseurs', ent.plan!.limits.supervisors] as const) : (['agents', ent.plan!.limits.agents] as const);
    FarmAccess.assertBelowLimit(resource, limit, await this.members.countByOwnerAndRole(c.ownerId, c.role));

    const account = await this.accounts.provision({ name: c.name, phone: c.phone, createdBy: c.ownerId });
    if (account.userId === c.ownerId) throw new OwnerCannotBeMemberError();
    if (await this.members.findInFarm(farm.id, account.userId)) throw new MemberAlreadyInFarmError();

    const member = Member.add({
      id: this.ids.next(), farmId: farm.id, ownerId: c.ownerId, userId: account.userId, name: account.name, phone: account.phone, role: c.role,
      scopeSpecies: c.scopeSpecies, scopeBatchIds: c.scopeBatchIds, remuneration: c.remuneration, now: this.clock.now(),
    });
    await this.members.save(member);
    return { member: this.mapper.member(member, true), accountCreated: account.created, accessCode: account.code };
  }
}

@Injectable()
export class UpdateMemberUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository, private readonly clock: Clock, private readonly mapper: FarmsMapper) {}

  async execute(c: { ownerId: string; farmId: string; memberId: string; role?: MemberRole; scopeSpecies?: Species[]; scopeBatchIds?: string[]; remuneration?: { amount: number; period: SalaryPeriod }; active?: boolean }): Promise<MemberView> {
    await this.access.ownedFarm(c.farmId, c.ownerId);
    const ent = await this.access.writable(c.ownerId);
    const m = await this.members.find(c.memberId);
    if (!m || m.farmId !== c.farmId) throw new MemberNotFoundError();
    if (c.role && c.role !== m.role) {
      const [resource, limit] = c.role === 'SUPERVISOR' ? (['superviseurs', ent.plan!.limits.supervisors] as const) : (['agents', ent.plan!.limits.agents] as const);
      FarmAccess.assertBelowLimit(resource, limit, await this.members.countByOwnerAndRole(c.ownerId, c.role));
    }
    m.update({ role: c.role, scopeSpecies: c.scopeSpecies, scopeBatchIds: c.scopeBatchIds, remuneration: c.remuneration, active: c.active }, this.clock.now());
    await this.members.save(m);
    return this.mapper.member(m, true);
  }
}

@Injectable()
export class RemoveMemberUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository) {}
  async execute(c: { ownerId: string; farmId: string; memberId: string }): Promise<void> {
    await this.access.ownedFarm(c.farmId, c.ownerId);
    await this.access.writable(c.ownerId);
    const m = await this.members.find(c.memberId);
    if (!m || m.farmId !== c.farmId) throw new MemberNotFoundError();
    m.markRemoved();
    await this.members.delete(m);
  }
}

/** Le propriétaire voit toute l'équipe avec les rémunérations ; un superviseur voit l'équipe sans rémunérations ; un agent ne voit que lui-même. */
@Injectable()
export class ListMembersUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository, private readonly mapper: FarmsMapper) {}
  async execute(c: { farmId: string; userId: string }): Promise<MemberView[]> {
    const { farm, member } = await this.access.readableFarm(c.farmId, c.userId);
    const all = await this.members.listByFarm(farm.id);
    if (!member) return all.map((m) => this.mapper.member(m, true));
    if (member.role === 'SUPERVISOR') return all.map((m) => this.mapper.member(m, false));
    return [this.mapper.member(member, false)];
  }
}

/** Le propriétaire redonne un code à un membre de sa ferme (code oublié, téléphone perdu). Le code n'est affiché qu'une fois. */
@Injectable()
export class ResetMemberCodeUseCase {
  constructor(private readonly access: FarmAccess, private readonly members: MemberRepository, private readonly accounts: AccountsPort) {}
  async execute(c: { ownerId: string; farmId: string; memberId: string }): Promise<{ accessCode: string }> {
    await this.access.ownedFarm(c.farmId, c.ownerId);
    await this.access.writable(c.ownerId);
    const m = await this.members.find(c.memberId);
    if (!m || m.farmId !== c.farmId) throw new MemberNotFoundError();
    return { accessCode: await this.accounts.resetCode(m.userId, c.ownerId) };
  }
}
