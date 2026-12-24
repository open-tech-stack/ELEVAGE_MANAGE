import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Clock, IdGenerator } from '@elevage/common';
import { PlatformRole } from '@elevage/contracts';
import { AUTH_CONFIG, AuthConfig } from '../../config/auth.config';
import { PhoneNumber, PhoneRules } from '../../domain/phone-number';
import { CodeHasher } from '../../domain/ports/security.ports';
import { UserRepository } from '../../domain/ports/user.repository';
import { User } from '../../domain/user.entity';
import { PHONE_RULES } from '../phone-rules';

const DEMO = [
  { name: 'Adama Sawadogo', phone: '70000001', code: '111111', role: PlatformRole.None },
  { name: 'Issa Ouedraogo', phone: '70000002', code: '222222', role: PlatformRole.None },
  { name: 'Awa Traoré', phone: '70000003', code: '333333', role: PlatformRole.None },
  { name: 'Paul Zongo', phone: '70000004', code: '444444', role: PlatformRole.None },
  { name: 'Open Numeric', phone: '70000009', code: '999999', role: PlatformRole.SuperAdmin },
];

/** Crée le premier compte Open Numeric (configuration) et, en développement seulement, les comptes de démonstration du frontend. */
@Injectable()
export class PlatformBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Bootstrap');
  constructor(
    private readonly users: UserRepository, private readonly hasher: CodeHasher, private readonly ids: IdGenerator, private readonly clock: Clock,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig, @Inject(PHONE_RULES) private readonly rules: PhoneRules,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const { BOOTSTRAP_ADMIN_PHONE: phone, BOOTSTRAP_ADMIN_CODE: code } = this.config;
    if (phone && code) await this.ensure(this.config.BOOTSTRAP_ADMIN_NAME, phone, code, PlatformRole.SuperAdmin);
    if (this.config.SEED_DEMO) {
      if (this.config.NODE_ENV === 'production') { this.logger.error('SEED_DEMO est ignoré en production'); return; }
      for (const d of DEMO) await this.ensure(d.name, d.phone, d.code, d.role);
    }
  }

  private async ensure(name: string, rawPhone: string, code: string, role: PlatformRole): Promise<void> {
    const phone = PhoneNumber.parse(rawPhone, this.rules).value;
    if (await this.users.findByPhone(phone)) return;
    const user = User.register({ id: this.ids.next(), name, phone, codeHash: await this.hasher.hash(code), now: this.clock.now(), platformRole: role });
    await this.users.save(user);
    this.logger.log(`Compte créé : ${name} (${role})`);
  }
}
