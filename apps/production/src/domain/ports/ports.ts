import type { Entitlements, Page, StockMoveKind } from '@elevage/contracts';
import type { BatchEvent } from '../batch-event.entity';
import type { DomainFact } from '../domain-fact';
import type { StockItem } from '../stock-item.entity';

export interface PageRequest { page: number; pageSize: number }

/** Un mouvement de stock à enregistrer ; `delta` positif = entrée, négatif = sortie. L'application atomique évite les stocks négatifs, même avec deux saisies simultanées. */
export interface StockMovePlan { id: string; itemId: string; farmId: string; kind: StockMoveKind; delta: number; label: string; occurredOn: Date; batchEventId: string | null; recordedBy: string; facts?: DomainFact[] }
export interface StockMoveRecord { id: string; itemId: string; farmId: string; kind: StockMoveKind; delta: number; label: string; occurredOn: Date; batchEventId: string | null; recordedBy: string; createdAt: Date }

export interface BatchEventFilter { farmId: string; batchId?: string; type?: string; from?: Date; to?: Date }
export interface BatchFigures {
  feedKg: number; feedingsCount: number; added: number; lost: number;
  weighings: Array<{ on: Date; avgWeightG: number; sampleSize: number | null }>;
  lastWater: { on: Date; temp: number | null; ph: number | null; o2: number | null } | null;
}
export abstract class BatchEventRepository {
  abstract find(id: string): Promise<BatchEvent | null>;
  abstract search(filter: BatchEventFilter, page: PageRequest): Promise<Page<BatchEvent>>;
  /** Enregistre la ligne (et son éventuelle sortie de stock) en une seule transaction. */
  abstract save(event: BatchEvent, stock?: StockMovePlan): Promise<void>;
  abstract delete(event: BatchEvent, restock?: StockMovePlan): Promise<void>;
  abstract figures(batchId: string): Promise<BatchFigures>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract deleteByBatch(batchId: string): Promise<number>;
}

export abstract class StockRepository {
  abstract findItem(id: string): Promise<StockItem | null>;
  abstract listItems(farmId: string): Promise<StockItem[]>;
  abstract nameTaken(farmId: string, name: string, exceptId?: string): Promise<boolean>;
  /** Crée l'article ; s'il a une quantité de départ, un mouvement d'entrée l'accompagne. */
  abstract createItem(item: StockItem, opening: StockMovePlan | null): Promise<void>;
  abstract saveItem(item: StockItem): Promise<void>;
  abstract deleteItem(id: string): Promise<void>;
  /** Applique le mouvement et met la quantité à jour de façon atomique ; lève une erreur si le stock deviendrait négatif. Renvoie la nouvelle quantité. */
  abstract applyMove(plan: StockMovePlan): Promise<number>;
  abstract listMoves(filter: { farmId: string; itemId?: string }, page: PageRequest): Promise<Page<StockMoveRecord>>;
  abstract deleteByFarm(farmId: string): Promise<number>;
}

export interface ProtocolApplicationRecord { batchId: string; farmId: string; templateCode: string; templateVersion: number; tasksCreated: number; appliedBy: string; appliedAt: Date }
export abstract class ProtocolApplicationRepository {
  abstract find(batchId: string): Promise<ProtocolApplicationRecord | null>;
  /** Réserve l'application : faux si le lot en a déjà une (garde contre les doubles clics). */
  abstract claim(r: ProtocolApplicationRecord): Promise<boolean>;
  abstract update(batchId: string, tasksCreated: number): Promise<void>;
  abstract release(batchId: string): Promise<void>;
  abstract deleteByFarm(farmId: string): Promise<number>;
  abstract deleteByBatch(batchId: string): Promise<number>;
}

export type FarmRole = 'OWNER' | 'SUPERVISOR' | 'AGENT';
export interface FarmAccessInfo { farmId: string; ownerId: string; myRole: FarmRole }
export interface BatchInfo { id: string; name: string; species: 'BROILER' | 'CATFISH'; initialCount: number; startedOn: Date; active: boolean }
/** Accès à la ferme, lu avec le jeton de l'utilisateur : le service farms décide qui a le droit de la voir. */
export abstract class FarmPort {
  abstract access(farmId: string, bearer: string): Promise<FarmAccessInfo>;
  abstract batches(farmId: string, bearer: string): Promise<BatchInfo[]>;
}
export abstract class EntitlementsPort { abstract get(ownerId: string): Promise<Entitlements> }

export interface NewTaskRequest { farmId: string; batchId: string; title: string; description: string; category: string; priority: string; dueAt: string; recurrence: string; proofRequired: boolean; assigneeId?: string }
/** Création de tâches chez le service tasks, avec le jeton du responsable : les droits sont vérifiés là-bas. */
export abstract class TasksPort { abstract create(task: NewTaskRequest, bearer: string): Promise<void> }
/** Pertes déclarées dans le service health : servent à estimer l'effectif vivant d'un lot. */
export abstract class FinancePort { abstract soldByBatch(farmId: string, bearer: string): Promise<Map<string, number>> }
export abstract class HealthPort { abstract lossesByBatch(farmId: string, bearer: string): Promise<Map<string, number>> }

export interface TemplateValidationView { code: string; version: number; validatedBy: string; validatedAt: Date }
export abstract class TemplateValidationRepository {
  abstract list(): Promise<TemplateValidationView[]>;
  abstract save(v: TemplateValidationView & { userId: string }): Promise<void>;
}
