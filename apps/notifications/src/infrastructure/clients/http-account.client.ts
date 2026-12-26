import { Injectable } from '@nestjs/common';
import { ServiceUnavailableError } from '@elevage/common';
import { ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { AccountContact, AccountPort } from '../../domain/ports/ports';

@Injectable()
export class HttpAccountClient extends AccountPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async contact(userId: string): Promise<AccountContact | null> {
    const r = await this.http.call<AccountContact>(ServiceName.Auth, 'GET', `/internal/accounts/${userId}`);
    if (r.status === 404) return null;
    if (r.status !== 200) throw new ServiceUnavailableError('Impossible de lire le compte', { service: ServiceName.Auth, status: r.status });
    return r.body;
  }
}
