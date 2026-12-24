import { Injectable, Logger } from '@nestjs/common';
import { CodeDelivery, CodeDeliveryRequest } from '../../domain/ports/security.ports';

const SUBJECTS: Record<CodeDeliveryRequest['reason'], string> = {
  'account-created': 'compte créé', 'code-reset': 'nouveau code', 'account-reactivated': 'compte réactivé',
};

/**
 * Remise simulée : rien n'est envoyé, le code n'est pas écrit dans les journaux.
 * Le service notifications fournira l'implémentation réelle (SMS) derrière le même port.
 */
@Injectable()
export class SimulatedCodeDelivery extends CodeDelivery {
  private readonly logger = new Logger('CodeDelivery');
  async deliver(req: CodeDeliveryRequest): Promise<void> {
    this.logger.log(`[simulé] SMS « ${SUBJECTS[req.reason]} » pour ${req.phone.slice(0, -4)}••••, code ••••••`);
  }
}
