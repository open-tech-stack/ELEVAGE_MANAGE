import { Body, Controller, Get, HttpCode, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { AskAssistantUseCase, GetUsageUseCase } from '../../application/use-cases/assistant.use-cases';
import { ChatDto, ChatResponseDto, UsageDto, UsageQueryDto } from '../dto/ai.dto';
import { ApiErrorDto } from '../dto/error.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');

@ApiTags('Assistant IA')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('ai')
export class AssistantController {
  constructor(private readonly ask: AskAssistantUseCase, private readonly usage: GetUsageUseCase) {}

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
}
