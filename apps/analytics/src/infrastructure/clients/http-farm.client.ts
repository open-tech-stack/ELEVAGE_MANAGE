import { Injectable } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError } from '@elevage/common';
import { ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmNotFoundError } from '../../domain/errors';
import { FarmAccessInfo, FarmPort } from '../../domain/ports/ports';

@Injectable()
export class HttpFarmClient extends FarmPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async access(farmId: string, bearer: string): Promise<FarmAccessInfo> {
    const r = await this.http.call<{ id: string; ownerId: string; myRole: FarmAccessInfo['myRole'] }>(ServiceName.Farms, 'GET', `/farms/${farmId}`, { bearer });
    if (r.status === 404) throw new FarmNotFoundError();
    if (r.status === 423) throw new FarmSuspendedError((r.body as { message?: string } | undefined)?.message);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de lire la ferme', { service: ServiceName.Farms, status: r.status });
    return { farmId: r.body.id, ownerId: r.body.ownerId, myRole: r.body.myRole };
  }
}
