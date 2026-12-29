import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { parseDay } from '../../domain/day';
import { DeleteBatchEventUseCase, ListBatchEventsUseCase, RecordBatchEventUseCase } from '../../application/use-cases/batch-event.use-cases';
import { ApplyProtocolUseCase, GetProtocolUseCase, ListProtocolsUseCase } from '../../application/use-cases/protocol.use-cases';
import { GetBatchStatsUseCase, GetProductionSummaryUseCase } from '../../application/use-cases/stats.use-cases';
import { CreateStockItemUseCase, DeleteStockItemUseCase, ListStockMovesUseCase, ListStockUseCase, MoveStockUseCase, UpdateStockItemUseCase } from '../../application/use-cases/stock.use-cases';
import {
  ApplyProtocolDto, BatchEventDto, BatchEventPageDto, BatchStatsQueryDto, CreateStockItemDto, FarmQueryDto, ListBatchEventsQueryDto, ListMovesQueryDto, MoveStockDto, ProtocolApplyResultDto,
  RecordBatchEventDto, StockItemDto, StockMovePageDto, UpdateStockItemDto,
} from '../dto/production.dto';
import { ApiErrorDto } from '../dto/error.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
const day = (v: string | undefined, label: string): Date | undefined => (v ? parseDay(v, label) : undefined);

@ApiTags('Production : journal des lots, stock et protocoles')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('production')
export class ProductionController {
  constructor(
    private readonly record: RecordBatchEventUseCase, private readonly list: ListBatchEventsUseCase, private readonly remove: DeleteBatchEventUseCase, private readonly stats: GetBatchStatsUseCase,
    private readonly summary: GetProductionSummaryUseCase, private readonly listStock: ListStockUseCase, private readonly createStock: CreateStockItemUseCase, private readonly updateStock: UpdateStockItemUseCase,
    private readonly deleteStock: DeleteStockItemUseCase, private readonly moveStock: MoveStockUseCase, private readonly listMoves: ListStockMovesUseCase, private readonly listProtocols: ListProtocolsUseCase,
    private readonly getProtocol: GetProtocolUseCase, private readonly applyProtocol: ApplyProtocolUseCase,
  ) {}

  private c(p: Principal, req: Request) { return { userId: p.userId, bearer: bearerOf(req) }; }

  // --- Journal du lot ---
  @Post('events')
  @ApiOperation({ summary: 'Enregistrer une ligne du journal d\u2019un lot actif', description: 'Distribution, pesée, mesures d\u2019eau, note : tout membre de la ferme. Ajout ou perte d\u2019animaux : propriétaire et superviseurs. Une distribution peut débiter un article de stock (`stockItemId`, en kg) dans la même opération. Les morts se déclarent dans `POST /health/mortalities`. Écriture refusée si l\u2019abonnement n\u2019est pas actif.' })
  @ApiCreatedResponse({ type: BatchEventDto })
  doRecord(@Body() dto: RecordBatchEventDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<BatchEventDto> {
    return this.record.execute({ ...this.c(p, req), ...dto, occurredOn: day(dto.occurredOn, 'occurredOn') });
  }

  @Get('events')
  @ApiOperation({ summary: 'Journal de la ferme', description: 'Du plus récent au plus ancien ; filtres lot, type et période.' })
  @ApiOkResponse({ type: BatchEventPageDto })
  doList(@Query() q: ListBatchEventsQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<BatchEventPageDto> {
    return this.list.execute({ ...this.c(p, req), farmId: q.farmId, batchId: q.batchId, type: q.type, from: day(q.from, 'from'), to: day(q.to, 'to'), page: { page: q.page, pageSize: q.pageSize } });
  }

  @Delete('events/:eventId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une ligne du journal (propriétaire ou superviseur)', description: 'Une distribution débitée du stock est recréditée.' })
  async doDelete(@Param('eventId', ParseUUIDPipe) eventId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.remove.execute({ ...this.c(p, req), eventId }); }

  // --- Chiffres ---
  @Get('summary')
  @ApiOperation({ summary: 'Vue d\u2019ensemble de la ferme', description: 'Articles bientôt en rupture et, pour chaque lot actif, aliment des 7 derniers jours et dernier poids moyen.' })
  @ApiOkResponse({ type: Object })
  doSummary(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request) { return this.summary.execute({ ...this.c(p, req), farmId: q.farmId }); }

  @Get('batches/:batchId/stats')
  @ApiOperation({ summary: 'Chiffres d\u2019un lot', description: 'Aliment distribué, pesées, écart au poids visé, effectif vivant (avec les pertes du service health) et indice de consommation.' })
  @ApiOkResponse({ type: Object })
  doStats(@Param('batchId', ParseUUIDPipe) batchId: string, @Query() q: BatchStatsQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request) { return this.stats.execute({ ...this.c(p, req), farmId: q.farmId, batchId }); }

  // --- Stock ---
  @Get('stock')
  @ApiOperation({ summary: 'Stock de la ferme', description: 'Quantité, jours restants au rythme estimé et alerte de rupture (moins de 7 jours).' })
  @ApiOkResponse({ type: [StockItemDto] })
  doListStock(@Query() q: FarmQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<StockItemDto[]> { return this.listStock.execute({ ...this.c(p, req), farmId: q.farmId }); }

  @Post('stock')
  @ApiOperation({ summary: 'Créer un article de stock (propriétaire ou superviseur)' })
  @ApiCreatedResponse({ type: StockItemDto })
  doCreateStock(@Body() dto: CreateStockItemDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<StockItemDto> { return this.createStock.execute({ ...this.c(p, req), ...dto }); }

  @Patch('stock/:itemId')
  @ApiOperation({ summary: 'Modifier un article (nom, unité, consommation, coût)', description: 'La quantité ne se change que par un mouvement (`POST /production/stock/:itemId/moves`).' })
  @ApiOkResponse({ type: StockItemDto })
  doUpdateStock(@Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: UpdateStockItemDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<StockItemDto> { return this.updateStock.execute({ ...this.c(p, req), itemId, ...dto }); }

  @Delete('stock/:itemId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un article et son historique (propriétaire ou superviseur)' })
  async doDeleteStock(@Param('itemId', ParseUUIDPipe) itemId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.deleteStock.execute({ ...this.c(p, req), itemId }); }

  @Post('stock/:itemId/moves')
  @ApiOperation({ summary: 'Noter une entrée de stock ou corriger l\u2019inventaire', description: 'Pas de paiement ici : la plateforme n\u2019achète ni ne vend. Une sortie ne peut pas rendre le stock négatif (`STOCK_INSUFFICIENT`).' })
  @ApiCreatedResponse({ type: StockItemDto })
  doMove(@Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: MoveStockDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<StockItemDto> {
    return this.moveStock.execute({ ...this.c(p, req), itemId, kind: dto.kind, qty: dto.qty, label: dto.label, occurredOn: day(dto.occurredOn, 'occurredOn') });
  }

  @Get('stock-moves')
  @ApiOperation({ summary: 'Mouvements de stock', description: 'Du plus récent au plus ancien ; filtre par article.' })
  @ApiOkResponse({ type: StockMovePageDto })
  doListMoves(@Query() q: ListMovesQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<StockMovePageDto> {
    return this.listMoves.execute({ ...this.c(p, req), farmId: q.farmId, itemId: q.itemId, page: { page: q.page, pageSize: q.pageSize } });
  }

  // --- Protocoles ---
  @Get('templates')
  @ApiOperation({ summary: 'Protocoles de référence par espèce', description: 'Courbe de poids, alimentation par phase, calendrier des tâches, équipement, règles.' })
  @ApiOkResponse({ type: [Object] })
  doTemplates() { return this.listProtocols.execute(); }

  @Get('templates/:code')
  @ApiParam({ name: 'code', example: 'broiler' })
  @ApiOperation({ summary: 'Un protocole de référence' })
  @ApiOkResponse({ type: Object })
  doTemplate(@Param('code') code: string) { return this.getProtocol.execute(code); }

  @Post('batches/:batchId/protocol')
  @ApiOperation({ summary: 'Appliquer le protocole de l\u2019espèce à un lot (propriétaire ou superviseur)', description: 'Crée les tâches datées dans le service tasks. Une seule fois par lot (`PROTOCOL_ALREADY_APPLIED`). Les tâches déjà échues sont ignorées sauf `includePast`.' })
  @ApiCreatedResponse({ type: ProtocolApplyResultDto })
  doApply(@Param('batchId', ParseUUIDPipe) batchId: string, @Body() dto: ApplyProtocolDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ProtocolApplyResultDto> {
    return this.applyProtocol.execute({ ...this.c(p, req), batchId, farmId: dto.farmId, assigneeId: dto.assigneeId, includePast: dto.includePast });
  }
}
