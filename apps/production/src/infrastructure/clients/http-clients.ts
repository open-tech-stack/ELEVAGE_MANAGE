import { Injectable } from '@nestjs/common';
import { FarmSuspendedError, ServiceUnavailableError, ValidationError } from '@elevage/common';
import { Entitlements, ServiceName } from '@elevage/contracts';
import { PeerHttpClient } from '@elevage/discovery';
import { FarmNotFoundError } from '../../domain/errors';
import { BatchInfo, EntitlementsPort, FarmAccessInfo, FarmPort, FinancePort, HealthPort, NewTaskRequest, TasksPort } from '../../domain/ports/ports';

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
    const rows = await this.get<Array<{ id: string; name: string; species: BatchInfo['species']; initialCount: number; startedOn: string; status: string }>>(`/farms/${farmId}/batches`, bearer);
    return rows.map((b) => ({ id: b.id, name: b.name, species: b.species, initialCount: b.initialCount, startedOn: new Date(`${b.startedOn.slice(0, 10)}T00:00:00.000Z`), active: b.status === 'ACTIVE' }));
  }
}

@Injectable()
export class HttpTasksClient extends TasksPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async create(task: NewTaskRequest, bearer: string): Promise<void> {
    const r = await this.http.call<{ message?: string }>(ServiceName.Tasks, 'POST', '/tasks', { bearer, body: task });
    if (r.status === 201 || r.status === 200) return;
    if (r.status >= 400 && r.status < 500) throw new ValidationError(r.body?.message ?? 'Le service des tâches a refusé une tâche du protocole', 'TASK_CREATION_REFUSED', { status: r.status });
    throw new ServiceUnavailableError('Impossible de créer les tâches', { service: ServiceName.Tasks, status: r.status });
  }
}

/** Pertes déclarées par lot, lues dans la synthèse santé. Si le service santé ne répond pas, les statistiques s'en passent. */
@Injectable()
export class HttpHealthClient extends HealthPort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async lossesByBatch(farmId: string, bearer: string): Promise<Map<string, number>> {
    try {
      const r = await this.http.call<{ batches?: Array<{ batchId: string; totalLosses: number }> }>(ServiceName.Health, 'GET', `/health/summary?farmId=${farmId}`, { bearer });
      return new Map(r.status === 200 ? (r.body.batches ?? []).map((b) => [b.batchId, b.totalLosses]) : []);
    } catch { return new Map(); }
  }
}

/** Animaux vendus par lot, lus dans le service finance (quantités seulement). Sans réponse, l'effectif ne les déduit pas. */
@Injectable()
export class HttpFinanceClient extends FinancePort {
  constructor(private readonly http: PeerHttpClient) { super(); }
  async soldByBatch(farmId: string, bearer: string): Promise<Map<string, number>> {
    try {
      const r = await this.http.call<{ batches?: Array<{ batchId: string; sold: number }> }>(ServiceName.Finance, 'GET', `/finance/sold-animals?farmId=${farmId}`, { bearer });
      return new Map(r.status === 200 ? (r.body.batches ?? []).map((b) => [b.batchId, b.sold]) : []);
    } catch { return new Map(); }
  }
}
