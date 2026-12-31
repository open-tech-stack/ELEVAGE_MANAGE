import { Injectable, Logger } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError } from '@elevage/common';
import { Entitlements, SalaryPeriod, ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmNotFoundError } from '../../domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort, TeamMember, WithdrawalInfo, WithdrawalPort } from '../../domain/ports/ports';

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
  async batches(farmId: string, bearer: string): Promise<BatchInfo[]> {
    return (await this.get<Array<{ id: string; name: string; initialCount: number; status: string }>>(`/farms/${farmId}/batches`, bearer)).map((b) => ({ id: b.id, name: b.name, initialCount: b.initialCount, active: b.status === 'ACTIVE' }));
  }
  async members(farmId: string, bearer: string): Promise<TeamMember[]> {
    const rows = await this.get<Array<{ userId: string; name: string; role: 'SUPERVISOR' | 'AGENT'; active: boolean; remuneration?: { amount: number; period: SalaryPeriod } }>>(`/farms/${farmId}/members`, bearer);
    return rows.map((m) => ({ userId: m.userId, name: m.name, role: m.role, active: m.active, remuneration: m.remuneration ?? null }));
  }
}

@Injectable()
export class HttpWithdrawalClient extends WithdrawalPort {
  private readonly logger = new Logger('HttpWithdrawalClient');
  constructor(private readonly http: PeerHttpClient) { super(); }
  async active(farmId: string, bearer: string): Promise<{ available: boolean; items: WithdrawalInfo[] }> {
    try {
      const r = await this.http.call<WithdrawalInfo[]>(ServiceName.Health, 'GET', `/health/withdrawals?farmId=${farmId}`, { bearer });
      if (r.status !== 200) { this.logger.warn(`health a répondu ${r.status}`); return { available: false, items: [] }; }
      return { available: true, items: r.body.map((w) => ({ batchId: w.batchId, productName: w.productName, withdrawalEndsOn: w.withdrawalEndsOn, daysLeft: w.daysLeft })) };
    } catch (e) { this.logger.warn(`health injoignable : ${(e as Error).message}`); return { available: false, items: [] }; }
  }
}
