import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { ListBatchesUseCase, ManageBatchUseCase, StartBatchUseCase } from '../../application/use-cases/batch.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { BatchDto, CloseBatchDto, ListBatchesQueryDto, StartBatchDto, UpdateBatchDto } from '../dto/farms.dto';

@ApiTags('Lots')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('farms/:farmId/batches')
export class BatchesController {
  constructor(private readonly start: StartBatchUseCase, private readonly manage: ManageBatchUseCase, private readonly list: ListBatchesUseCase) {}

  @Post()
  @ApiOperation({ summary: 'Mettre en place un lot (propriétaire)', description: 'Limité par la formule (lots en cours, toutes fermes confondues).' })
  @ApiCreatedResponse({ type: BatchDto })
  doStart(@Param('farmId', ParseUUIDPipe) farmId: string, @Body() dto: StartBatchDto, @CurrentPrincipal() p: Principal): Promise<BatchDto> {
    return this.start.execute({ ownerId: p.userId, farmId, species: dto.species, name: dto.name, initialCount: dto.initialCount, startedOn: new Date(dto.startedOn), notes: dto.notes });
  }

  @Get()
  @ApiOperation({ summary: 'Lots de la ferme', description: 'Un agent ne voit que les lots de son périmètre.' })
  @ApiOkResponse({ type: [BatchDto] })
  doList(@Param('farmId', ParseUUIDPipe) farmId: string, @Query() q: ListBatchesQueryDto, @CurrentPrincipal() p: Principal): Promise<BatchDto[]> { return this.list.execute({ farmId, userId: p.userId, status: q.status }); }

  @Patch(':batchId')
  @ApiOperation({ summary: 'Corriger un lot en cours (propriétaire)' })
  @ApiOkResponse({ type: BatchDto })
  doUpdate(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('batchId', ParseUUIDPipe) batchId: string, @Body() dto: UpdateBatchDto, @CurrentPrincipal() p: Principal): Promise<BatchDto> {
    return this.manage.update({ ownerId: p.userId, farmId, batchId, ...dto });
  }

  @Post(':batchId/close') @HttpCode(200)
  @ApiOperation({ summary: 'Clôturer un lot (propriétaire)' })
  @ApiOkResponse({ type: BatchDto })
  doClose(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('batchId', ParseUUIDPipe) batchId: string, @Body() dto: CloseBatchDto, @CurrentPrincipal() p: Principal): Promise<BatchDto> {
    return this.manage.close({ ownerId: p.userId, farmId, batchId, closedOn: dto.closedOn ? new Date(dto.closedOn) : undefined });
  }

  @Delete(':batchId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un lot (propriétaire)' })
  async doDelete(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('batchId', ParseUUIDPipe) batchId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.manage.remove({ ownerId: p.userId, farmId, batchId }); }
}
