import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { PlatformFarmView, PlatformFarmsReader } from '../../domain/ports/platform-reader';
import { CreateFarmUseCase, DeleteFarmUseCase, GetFarmContentProfileUseCase, GetFarmUseCase, ListMyFarmsUseCase, SetFarmSuspensionUseCase, UpdateFarmUseCase } from '../../application/use-cases/farm.use-cases';
import { CreateFarmDto, FarmContentProfileDto, FarmDetailDto, FarmDto, SuspendFarmDto, UpdateFarmDto } from '../dto/farms.dto';
import { ApiErrorDto } from '../dto/error.dto';

@ApiTags('Fermes')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('farms')
export class FarmsController {
  constructor(
    private readonly create: CreateFarmUseCase, private readonly update: UpdateFarmUseCase, private readonly remove: DeleteFarmUseCase,
    private readonly list: ListMyFarmsUseCase, private readonly get: GetFarmUseCase, private readonly profile: GetFarmContentProfileUseCase,
    private readonly platform: PlatformFarmsReader, private readonly suspension: SetFarmSuspensionUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Créer une ferme (propriétaire)', description: 'Exige un abonnement actif ; le nombre de fermes est limité par la formule (PLAN_LIMIT_REACHED).' })
  @ApiCreatedResponse({ type: FarmDto })
  doCreate(@Body() dto: CreateFarmDto, @CurrentPrincipal() p: Principal): Promise<FarmDto> { return this.create.execute({ ownerId: p.userId, ...dto }); }

  @Get()
  @ApiOperation({ summary: 'Mes fermes : celles que je possède et celles où je travaille' })
  @ApiOkResponse({ type: [FarmDto] })
  mine(@CurrentPrincipal() p: Principal): Promise<FarmDto[]> { return this.list.execute(p.userId); }

  @Get('platform/all') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Toutes les fermes (console Open Numeric)', description: 'Équipe (noms et rôles) et lots, sans téléphone, salaire ni donnée financière.' })
  @ApiOkResponse({ description: 'Liste des fermes avec équipe et lots' })
  allFarms(): Promise<PlatformFarmView[]> { return this.platform.all(); }

  @Post('platform/:farmId/suspend') @HttpCode(200) @PlatformRoles(PlatformRole.Support)
  @ApiOperation({ summary: 'Suspendre une ferme (console Open Numeric)', description: 'Motif obligatoire, montré au propriétaire. Toute la ferme est bloquée (équipe comprise) tant que la suspension dure ; les données sont gardées.' })
  @ApiOkResponse({ type: FarmDto })
  doSuspend(@Param('farmId', ParseUUIDPipe) farmId: string, @Body() dto: SuspendFarmDto, @CurrentPrincipal() p: Principal): Promise<FarmDto> { return this.suspension.execute({ farmId, by: p.userId, suspend: true, reason: dto.reason }); }

  @Post('platform/:farmId/resume') @HttpCode(200) @PlatformRoles(PlatformRole.Support)
  @ApiOperation({ summary: 'Lever la suspension d\u2019une ferme (console Open Numeric)' })
  @ApiOkResponse({ type: FarmDto })
  doResume(@Param('farmId', ParseUUIDPipe) farmId: string, @CurrentPrincipal() p: Principal): Promise<FarmDto> { return this.suspension.execute({ farmId, by: p.userId, suspend: false }); }

  @Get(':farmId')
  @ApiOperation({ summary: 'Détail d\u2019une ferme avec ses effectifs' })
  @ApiOkResponse({ type: FarmDetailDto })
  one(@Param('farmId', ParseUUIDPipe) farmId: string, @CurrentPrincipal() p: Principal): Promise<FarmDetailDto> { return this.get.execute({ farmId, userId: p.userId }); }

  @Patch(':farmId')
  @ApiOperation({ summary: 'Modifier une ferme (propriétaire)' })
  @ApiOkResponse({ type: FarmDto })
  doUpdate(@Param('farmId', ParseUUIDPipe) farmId: string, @Body() dto: UpdateFarmDto, @CurrentPrincipal() p: Principal): Promise<FarmDto> { return this.update.execute({ farmId, ownerId: p.userId, ...dto }); }

  @Delete(':farmId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une ferme (propriétaire)', description: 'Refusé pour la dernière ferme (LAST_FARM) et tant qu\u2019un lot est en cours (FARM_HAS_ACTIVE_BATCHES). Supprime aussi l\u2019équipe et les lots clôturés.' })
  async doDelete(@Param('farmId', ParseUUIDPipe) farmId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.remove.execute({ farmId, ownerId: p.userId }); }

  @Get(':farmId/content-profile')
  @ApiOperation({ summary: 'Contenu de la ferme (espèces, âges des lots)', description: 'Sert à proposer les guides adaptés à ce que contient la ferme.' })
  @ApiOkResponse({ type: FarmContentProfileDto })
  contentProfile(@Param('farmId', ParseUUIDPipe) farmId: string, @CurrentPrincipal() p: Principal): Promise<FarmContentProfileDto> { return this.profile.execute({ farmId, userId: p.userId }); }
}
