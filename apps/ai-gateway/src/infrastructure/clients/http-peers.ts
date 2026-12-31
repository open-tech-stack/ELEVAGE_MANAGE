import { Injectable } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError } from '@elevage/common';
import { Entitlements, ServiceName, Species } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmUnreachableError } from '../../domain/errors';
import { EntitlementsPort, FarmContext, FarmContextPort } from '../../domain/ports/ports';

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
export class HttpFarmContextClient extends FarmContextPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async get(farmId: string, bearer: string): Promise<FarmContext> {
    const [farm, profile] = await Promise.all([
      this.http.call<{ id: string; ownerId: string; name: string }>(ServiceName.Farms, 'GET', `/farms/${farmId}`, { bearer }),
      this.http.call<{ species: Species[]; batches: Array<{ species: Species; ageDays: number; status: string }> }>(ServiceName.Farms, 'GET', `/farms/${farmId}/content-profile`, { bearer }),
    ]);
    if (farm.status === 404 || profile.status === 404) throw new FarmUnreachableError();
    if (farm.status === 423) throw new FarmSuspendedError((farm.body as { message?: string } | undefined)?.message);
    if (farm.status !== 200 || profile.status !== 200) throw new ServiceUnavailableError('Impossible de lire la ferme', { service: ServiceName.Farms, status: farm.status });
    return { farmId, ownerId: farm.body.ownerId, name: farm.body.name, species: profile.body.species, batches: profile.body.batches };
  }
}
