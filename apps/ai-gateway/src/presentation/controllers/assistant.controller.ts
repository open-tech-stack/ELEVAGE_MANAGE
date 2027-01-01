import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { PlatformRole } from '@elevage/contracts';
import { AskAssistantUseCase, ClearHistoryUseCase, GetUsageUseCase, RatingStatsUseCase, ListHistoryUseCase, RateExchangeUseCase } from '../../application/use-cases/assistant.use-cases';
import { ChatDto, ChatResponseDto, ExchangeDto, RateDto, UsageDto, UsageQueryDto } from '../dto/ai.dto';
import { ApiErrorDto } from '../dto/error.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');

@ApiTags('Assistant IA')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('ai')
export class AssistantController {
  constructor(private readonly ask: AskAssistantUseCase, private readonly usage: GetUsageUseCase,
    private readonly history: ListHistoryUseCase, private readonly rate: RateExchangeUseCase, private readonly clear: ClearHistoryUseCase, private readonly stats: RatingStatsUseCase) {}

  @Post('chat') @HttpCode(200)
  @ApiOperation({
    summary: 'Poser une question à l\u2019assistant',
    description: 'Lecture seule : l\u2019assistant ne modifie jamais les données. Il ne donne ni médicament ni dose (réponse remplacée, `filtered: true`). ' +
      'Chaque question compte dans le quota mensuel de la formule du propriétaire ; une question en échec n\u2019est pas décomptée.',
  })
  @ApiOkResponse({ type: ChatResponseDto })
  chat(@Body() dto: ChatDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<ChatResponseDto> {
    return this.ask.execute({ userId: p.userId, bearer: bearerOf(req), message: dto.message, history: dto.history, farmId: dto.farmId });
  }

  @Get('usage')
  @ApiOperation({ summary: 'Questions utilisées et restantes ce mois-ci' })
  @ApiOkResponse({ type: UsageDto })
  getUsage(@Query() q: UsageQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<UsageDto> {
    return this.usage.execute({ userId: p.userId, bearer: bearerOf(req), farmId: q.farmId });
  }

  @Get('history')
  @ApiOperation({ summary: 'Mon historique avec l\u2019assistant', description: 'Visible par son seul auteur (ni le propriétaire, ni Open Numeric). 50 derniers échanges ; 200 et 90 jours conservés au plus.' })
  @ApiOkResponse({ type: [ExchangeDto] })
  list(@Query() q: UsageQueryDto, @CurrentPrincipal() p: Principal): Promise<ExchangeDto[]> { return this.history.execute({ userId: p.userId, farmId: q.farmId }); }

  @Put('history/:id/rating') @HttpCode(204)
  @ApiOperation({ summary: 'Noter une réponse (1 utile, -1 pas utile, 0 retire la note)' })
  async rateExchange(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RateDto, @CurrentPrincipal() p: Principal): Promise<void> { await this.rate.execute({ userId: p.userId, id, rating: dto.rating }); }

  @Delete('history')
  @ApiOperation({ summary: 'Effacer mon historique (d\u2019une ferme, ou hors ferme si farmId absent)' })
  async clearHistory(@Query() q: UsageQueryDto, @CurrentPrincipal() p: Principal): Promise<{ deleted: number }> { return { deleted: await this.clear.execute({ userId: p.userId, farmId: q.farmId }) }; }

  @Get('platform/ratings') @PlatformRoles(PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Avis sur les réponses (console)', description: 'Compteurs seulement : le texte des échanges reste privé à leur auteur.' })
  ratings(): Promise<{ up: number; down: number; total: number }> { return this.stats.execute(); }
}
