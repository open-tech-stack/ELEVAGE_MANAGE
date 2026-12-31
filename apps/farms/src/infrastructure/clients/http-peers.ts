import { Injectable } from '@nestjs/common';
import { ForbiddenError, ServiceUnavailableError, ValidationError } from '@elevage/common';
import { Entitlements, ErrorCode, ServiceName } from '@elevage/contracts';
import { AccountsPort, EntitlementsPort, ProvisionedAccount } from '../../domain/ports/peers';
import { PeerHttpClient } from '@elevage/discovery';

@Injectable()
export class HttpEntitlementsClient extends EntitlementsPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async get(ownerId: string): Promise<Entitlements> {
    const r = await this.http.call<Entitlements>(ServiceName.Billing, 'GET', `/internal/entitlements/${ownerId}`);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de vérifier l\u2019abonnement', { service: ServiceName.Billing, status: r.status });
    return r.body;
  }
}

@Injectable()
export class HttpAccountsClient extends AccountsPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async provision(input: { name: string; phone: string; createdBy: string }): Promise<ProvisionedAccount> {
    const r = await this.http.call<ProvisionedAccount & { message?: string }>(ServiceName.Auth, 'POST', '/internal/accounts', { body: input });
    if (r.status === 200) return r.body;
    // Erreur de saisie (numéro invalide…) : on la renvoie telle quelle au propriétaire.
    if (r.status === 400) throw new ValidationError(r.body?.message ?? 'Numéro de téléphone invalide', ErrorCode.InvalidPhone);
    throw new ServiceUnavailableError('Impossible de créer le compte du membre', { service: ServiceName.Auth, status: r.status });
  }
  async resetCode(userId: string, ownerId: string): Promise<string> {
    const r = await this.http.call<{ code?: string; message?: string }>(ServiceName.Auth, 'POST', `/internal/accounts/${userId}/reset-code`, { body: { ownerId } });
    if (r.status === 200 && r.body.code) return r.body.code;
    if (r.status === 403) throw new ForbiddenError(r.body?.message ?? 'Ce compte ne peut pas être réinitialisé ici');
    throw new ServiceUnavailableError('Impossible de réinitialiser le code', { service: ServiceName.Auth, status: r.status });
  }
}
