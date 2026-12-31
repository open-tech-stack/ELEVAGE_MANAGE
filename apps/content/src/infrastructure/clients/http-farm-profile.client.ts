import { Injectable } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError } from '@elevage/common';
import { ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmNotFoundError } from '../../domain/errors';
import { FarmContentProfile, FarmProfilePort } from '../../domain/ports/ports';

@Injectable()
export class HttpFarmProfileClient extends FarmProfilePort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async profile(farmId: string, bearer: string): Promise<FarmContentProfile> {
    const r = await this.http.call<FarmContentProfile>(ServiceName.Farms, 'GET', `/farms/${farmId}/content-profile`, { bearer });
    if (r.status === 404) throw new FarmNotFoundError();
    if (r.status === 423) throw new FarmSuspendedError((r.body as { message?: string } | undefined)?.message);
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de lire la ferme', { service: ServiceName.Farms, status: r.status });
    return r.body;
  }
}
