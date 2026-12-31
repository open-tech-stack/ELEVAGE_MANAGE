import { Injectable } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError } from '@elevage/common';
import { Entitlements, ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmNotFoundError } from '../../domain/errors';
import { EntitlementsPort, FarmAccessInfo, FarmPort, TeamMember } from '../../domain/ports/ports';

@Injectable()
export class HttpEntitlementsClient extends EntitlementsPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async get(ownerId: string): Promise<Entitlements> {
    const r = await this.http.call<Entitlements>(ServiceName.Billing, 'GET', `/internal/entitlements/${ownerId}`);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de vérifier l\u2019abonnement', { service: ServiceName.Billing, status: r.status });
    return r.body;
  }
}

/** Lit la ferme dans le service farms avec le jeton de l'utilisateur : si farms répond 404, la ferme n'existe pas pour lui. */
@Injectable()
export class HttpFarmClient extends FarmPort {
  constructor(private readonly http: PeerHttpClient) { super(); }

  private async get<T>(path: string, bearer: string): Promise<T> {
    const r = await this.http.call<T>(ServiceName.Farms, 'GET', path, { bearer });
    if (r.status === 404) throw new FarmNotFoundError();
    if (r.status === 423) throw new FarmSuspendedError((r.body as { message?: string } | undefined)?.message);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de lire la ferme', { service: ServiceName.Farms, status: r.status });
    return r.body;
  }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const f = await this.get<{ id: string; ownerId: string; myRole: FarmAccessInfo['myRole'] }>(`/farms/${farmId}`, bearer);
    return { farmId: f.id, ownerId: f.ownerId, myRole: f.myRole };
  }
  async members(farmId: string, bearer: string): Promise<TeamMember[]> {
    return (await this.get<Array<{ userId: string; name: string; active: boolean }>>(`/farms/${farmId}/members`, bearer)).map((m) => ({ userId: m.userId, name: m.name, active: m.active }));
  }
  async managerIds(farmId: string): Promise<string[]> {
    const r = await this.http.call<{ managerIds: string[] }>(ServiceName.Farms, 'GET', `/internal/farms/${farmId}/managers`);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de lire les responsables', { service: ServiceName.Farms, status: r.status });
    return r.body.managerIds;
  }
  async batchIds(farmId: string, bearer: string): Promise<string[]> { return (await this.get<Array<{ id: string }>>(`/farms/${farmId}/batches`, bearer)).map((b) => b.id); }
}
