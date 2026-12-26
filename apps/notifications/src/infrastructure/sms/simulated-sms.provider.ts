import { Injectable, Logger } from '@nestjs/common';
import { SmsProvider, SmsResult } from '../../domain/ports/ports';

/** Fournisseur de démarrage : n'envoie rien, garde seulement la trace dans la boîte d'envoi. Le texte n'est pas écrit dans les journaux. */
@Injectable()
export class SimulatedSmsProvider extends SmsProvider {
  readonly name = 'simulated';
  private readonly logger = new Logger('SimulatedSms');
  async send(phone: string): Promise<SmsResult> { this.logger.log(`SMS simulé vers ${phone.slice(0, 6)}…`); return { ok: true }; }
}
