import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { PartnerNotFoundError } from '../../domain/errors';
import { Partner, PartnerContent, PartnerKind, PartnerModel } from '../../domain/partner.entity';
import { PartnerRepository } from '../../domain/ports/ports';

export interface PartnerView {
  id: string; kind: PartnerKind; name: string; region: string; species: string[]; description: string; visible: boolean;
  /** Réservés à Open Numeric. */
  phone?: string; model?: PartnerModel; fee?: number; contacts?: number; paid?: boolean;
}
/** L'éleveur ne voit pas le numéro tant qu'il n'a pas demandé le contact : c'est ce qui compte les mises en relation. */
const publicView = (p: Partner): PartnerView => { const s = p.snapshot; return { id: s.id, kind: s.kind, name: s.name, region: s.region, species: s.species, description: s.description, visible: s.visible }; };
const staffView = (p: Partner): PartnerView => ({ ...publicView(p), phone: p.snapshot.phone, model: p.snapshot.model, fee: p.snapshot.fee, contacts: p.snapshot.contacts, paid: p.snapshot.paid });

@Injectable()
export class ListPartnersUseCase {
  constructor(private readonly partners: PartnerRepository) {}
  async execute(c: { staff: boolean; kind?: string; species?: string }): Promise<PartnerView[]> {
    const rows = await this.partners.list({ visible: c.staff ? undefined : true, kind: c.kind, species: c.species });
    return rows.map(c.staff ? staffView : publicView);
  }
}

@Injectable()
export class CreatePartnerUseCase {
  constructor(private readonly partners: PartnerRepository, private readonly ids: IdGenerator, private readonly clock: Clock) {}
  async execute(c: PartnerContent): Promise<PartnerView> { const p = Partner.create({ ...c, id: this.ids.next(), now: this.clock.now() }); await this.partners.save(p); return staffView(p); }
}

@Injectable()
export class UpdatePartnerUseCase {
  constructor(private readonly partners: PartnerRepository, private readonly clock: Clock) {}
  async execute(c: { partnerId: string } & Partial<PartnerContent>): Promise<PartnerView> {
    const p = await this.partners.find(c.partnerId); if (!p) throw new PartnerNotFoundError();
    const changes: Partial<PartnerContent> = { ...c }; delete (changes as { partnerId?: string }).partnerId; p.update(changes, this.clock.now()); await this.partners.save(p); return staffView(p);
  }
}

@Injectable()
export class DeletePartnerUseCase {
  constructor(private readonly partners: PartnerRepository) {}
  async execute(partnerId: string): Promise<void> { if (!(await this.partners.find(partnerId))) throw new PartnerNotFoundError(); await this.partners.delete(partnerId); }
}

@Injectable()
export class ContactPartnerUseCase {
  constructor(private readonly partners: PartnerRepository) {}
  async execute(partnerId: string): Promise<{ id: string; name: string; phone: string }> {
    const p = await this.partners.find(partnerId);
    if (!p || !p.snapshot.visible) throw new PartnerNotFoundError();
    p.registerContact(); await this.partners.save(p);
    return { id: p.id, name: p.snapshot.name, phone: p.snapshot.phone };
  }
}
