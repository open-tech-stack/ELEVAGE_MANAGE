import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { CreateGuideUseCase, DeleteGuideUseCase, GetGuideUseCase, ListGuidesUseCase, RecommendGuidesUseCase, SetPublishedUseCase, UpdateGuideUseCase, VerifyGuideUseCase } from '../../application/use-cases/guide.use-cases';
import { ListMyProgressUseCase, ProgressView, RecordProgressUseCase } from '../../application/use-cases/progress.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { CreateGuideDto, RecordProgressDto, GuideDto, GuidePageDto, ListGuidesQueryDto, RecommendationsDto, RecommendedQueryDto, UpdateGuideDto, VerifyGuideDto } from '../dto/content.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
const isStaff = (p: Principal): boolean => p.platformRole === PlatformRole.SuperAdmin || p.platformRole === PlatformRole.Content;

@ApiTags('Guides')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('content')
export class ContentController {
  constructor(
    private readonly create: CreateGuideUseCase, private readonly get: GetGuideUseCase, private readonly list: ListGuidesUseCase, private readonly update: UpdateGuideUseCase,
    private readonly publish: SetPublishedUseCase, private readonly verify: VerifyGuideUseCase, private readonly remove: DeleteGuideUseCase, private readonly recommend: RecommendGuidesUseCase,
    private readonly myProgress: ListMyProgressUseCase, private readonly recordProgress: RecordProgressUseCase,
  ) {}

  @Get('progress')
  @ApiOperation({ summary: 'Ma progression dans les guides', description: 'Guides lus et meilleur score de quiz, gardés côté serveur.' })
  @ApiOkResponse({ description: 'Liste de progressions' })
  doProgress(@CurrentPrincipal() p: Principal): Promise<ProgressView[]> { return this.myProgress.execute(p.userId); }

  @Post('progress') @HttpCode(200)
  @ApiOperation({ summary: 'Enregistrer un guide lu ou un score', description: 'Le meilleur score est gardé. Guide publié seulement.' })
  @ApiOkResponse({ description: 'Progression mise à jour' })
  doRecord(@Body() dto: RecordProgressDto, @CurrentPrincipal() p: Principal): Promise<ProgressView> { return this.recordProgress.execute({ userId: p.userId, ...dto }); }

  @Get('recommended')
  @ApiOperation({ summary: 'Guides adaptés à la ferme', description: 'Selon les espèces élevées et l\u2019âge des lots actifs : un propriétaire de poulets ne voit pas les guides du poisson-chat tant qu\u2019il n\u2019en élève pas. Vérifiés d\u2019abord. Tout membre de la ferme peut les lire.' })
  @ApiOkResponse({ type: RecommendationsDto })
  doRecommended(@Query() q: RecommendedQueryDto, @Req() req: Request): Promise<RecommendationsDto> { return this.recommend.execute({ farmId: q.farmId, bearer: bearerOf(req), topic: q.topic }); }

  @Get('guides')
  @ApiOperation({ summary: 'Catalogue des guides publiés', description: 'Filtres espèce, thème, statut de vérification, recherche. Open Numeric voit aussi les brouillons (`published=false`).' })
  @ApiOkResponse({ type: GuidePageDto })
  doList(@Query() q: ListGuidesQueryDto, @CurrentPrincipal() p: Principal): Promise<GuidePageDto> {
    return this.list.execute({ userId: p.userId, staff: isStaff(p), species: q.species, topic: q.topic, verification: q.verification, q: q.q, published: q.published, page: { page: q.page, pageSize: q.pageSize } });
  }

  @Get('guides/:guideId')
  @ApiOperation({ summary: 'Lire un guide', description: 'Un guide non publié n\u2019est visible que d\u2019Open Numeric.' })
  @ApiOkResponse({ type: GuideDto })
  doGet(@Param('guideId', ParseUUIDPipe) guideId: string, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.get.execute({ userId: p.userId, staff: isStaff(p), guideId }); }

  @Post('guides') @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Créer un guide (brouillon non vérifié)', description: 'Rôle Contenu Open Numeric.' })
  @ApiCreatedResponse({ type: GuideDto })
  doCreate(@Body() dto: CreateGuideDto, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.create.execute({ userId: p.userId, ...dto }); }

  @Patch('guides/:guideId') @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Modifier un guide', description: 'Modifier le texte d\u2019un guide vérifié le remet « à vérifier ».' })
  @ApiOkResponse({ type: GuideDto })
  doUpdate(@Param('guideId', ParseUUIDPipe) guideId: string, @Body() dto: UpdateGuideDto, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.update.execute({ userId: p.userId, guideId, ...dto }); }

  @Post('guides/:guideId/publish') @HttpCode(200) @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Publier un guide' })
  @ApiOkResponse({ type: GuideDto })
  doPublish(@Param('guideId', ParseUUIDPipe) guideId: string, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.publish.execute({ userId: p.userId, guideId, published: true }); }

  @Post('guides/:guideId/unpublish') @HttpCode(200) @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Retirer un guide de la publication' })
  @ApiOkResponse({ type: GuideDto })
  doUnpublish(@Param('guideId', ParseUUIDPipe) guideId: string, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.publish.execute({ userId: p.userId, guideId, published: false }); }

  @Put('guides/:guideId/verification') @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Fixer le statut de vérification', description: '`VERIFIED` exige une preuve : `method: VETERINARIAN` avec `name` et `contact`, ou `method: STANDARD` avec `reference`. Les autres statuts (PENDING, TO_REVIEW, UNVERIFIED) n\u2019en gardent aucune.' })
  @ApiOkResponse({ type: GuideDto })
  doVerify(@Param('guideId', ParseUUIDPipe) guideId: string, @Body() dto: VerifyGuideDto, @CurrentPrincipal() p: Principal): Promise<GuideDto> { return this.verify.execute({ userId: p.userId, guideId, ...dto }); }

  @Delete('guides/:guideId') @HttpCode(204) @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Supprimer un guide' })
  async doDelete(@Param('guideId', ParseUUIDPipe) guideId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.remove.execute({ userId: p.userId, guideId }); }
}
