import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import {
  CancelTaskUseCase, CompleteTaskUseCase, CreateTaskUseCase, DeleteTaskUseCase, GetSummaryUseCase, GetTaskUseCase, ListMyTasksUseCase, ListTasksUseCase, RequestPostponeUseCase, ReviewTaskUseCase, UpdateTaskUseCase,
} from '../../application/use-cases/task.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { CompleteTaskDto, CompletedTaskDto, CreateTaskDto, ListTasksQueryDto, MyTasksQueryDto, PostponeTaskDto, ReviewTaskDto, SummaryQueryDto, TaskDto, TaskPageDto, TaskSummaryDto, UpdateTaskDto } from '../dto/tasks.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
const date = (v?: string) => (v ? new Date(v) : undefined);

@ApiTags('Tâches')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly create: CreateTaskUseCase, private readonly update: UpdateTaskUseCase, private readonly complete: CompleteTaskUseCase, private readonly cancel: CancelTaskUseCase,
    private readonly remove: DeleteTaskUseCase, private readonly get: GetTaskUseCase, private readonly list: ListTasksUseCase, private readonly mine: ListMyTasksUseCase, private readonly summary: GetSummaryUseCase,
    private readonly postpone: RequestPostponeUseCase, private readonly review: ReviewTaskUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Créer une tâche (propriétaire ou superviseur)', description: 'L\u2019assigné doit faire partie de la ferme. Écriture refusée si l\u2019abonnement n\u2019est pas actif.' })
  @ApiCreatedResponse({ type: TaskDto })
  doCreate(@Body() dto: CreateTaskDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskDto> {
    return this.create.execute({ userId: p.userId, bearer: bearerOf(req), ...dto, dueAt: new Date(dto.dueAt) });
  }

  @Get()
  @ApiOperation({ summary: 'Tâches d\u2019une ferme', description: 'Trié par échéance. Un agent ne voit que les tâches qui lui sont assignées.' })
  @ApiOkResponse({ type: TaskPageDto })
  doList(@Query() q: ListTasksQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskPageDto> {
    return this.list.execute({ userId: p.userId, bearer: bearerOf(req), farmId: q.farmId, page: { page: q.page, pageSize: q.pageSize },
      query: { status: q.status, category: q.category, batchId: q.batchId, assigneeId: q.assigneeId, overdue: q.overdue, dueFrom: date(q.dueFrom), dueTo: date(q.dueTo) } });
  }

  @Get('mine')
  @ApiOperation({ summary: 'Mes tâches, toutes fermes confondues', description: 'Par défaut, celles à faire.' })
  @ApiOkResponse({ type: TaskPageDto })
  doMine(@Query() q: MyTasksQueryDto, @CurrentPrincipal() p: Principal): Promise<TaskPageDto> { return this.mine.execute({ userId: p.userId, status: q.status, overdue: q.overdue, page: { page: q.page, pageSize: q.pageSize } }); }

  @Get('summary')
  @ApiOperation({ summary: 'Compteurs de la ferme : à faire, en retard, pour aujourd\u2019hui, faites cette semaine' })
  @ApiOkResponse({ type: TaskSummaryDto })
  doSummary(@Query() q: SummaryQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskSummaryDto> { return this.summary.execute({ userId: p.userId, bearer: bearerOf(req), farmId: q.farmId }); }

  @Get(':taskId')
  @ApiOperation({ summary: 'Détail d\u2019une tâche' })
  @ApiOkResponse({ type: TaskDto })
  one(@Param('taskId', ParseUUIDPipe) taskId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskDto> { return this.get.execute({ userId: p.userId, bearer: bearerOf(req), taskId }); }

  @Patch(':taskId')
  @ApiOperation({ summary: 'Modifier une tâche à faire (propriétaire ou superviseur)', description: 'Changer `assigneeId` réassigne ; `null` retire le responsable.' })
  @ApiOkResponse({ type: TaskDto })
  doUpdate(@Param('taskId', ParseUUIDPipe) taskId: string, @Body() dto: UpdateTaskDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskDto> {
    return this.update.execute({ userId: p.userId, bearer: bearerOf(req), taskId, ...dto, dueAt: date(dto.dueAt) });
  }

  @Post(':taskId/complete') @HttpCode(200)
  @ApiOperation({ summary: 'Terminer une tâche', description: 'Par son responsable, un superviseur ou le propriétaire. Une tâche répétée crée sa prochaine occurrence (les échéances manquées sont sautées).' })
  @ApiOkResponse({ type: CompletedTaskDto })
  doComplete(@Param('taskId', ParseUUIDPipe) taskId: string, @Body() dto: CompleteTaskDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<CompletedTaskDto> {
    return this.complete.execute({ userId: p.userId, bearer: bearerOf(req), taskId, note: dto.note, proof: dto.proof });
  }

  @Post(':taskId/postpone') @HttpCode(200)
  @ApiOperation({ summary: 'Demander le report d\u2019une tâche à faire', description: 'Le responsable acceptera ou refusera via `/review`.' })
  @ApiOkResponse({ type: TaskDto })
  doPostpone(@Param('taskId', ParseUUIDPipe) taskId: string, @Body() dto: PostponeTaskDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskDto> {
    return this.postpone.execute({ userId: p.userId, bearer: bearerOf(req), taskId, reason: dto.reason, newDueAt: new Date(dto.newDueAt) });
  }

  @Post(':taskId/review') @HttpCode(200)
  @ApiOperation({ summary: 'Valider ou refuser (propriétaire ou superviseur)', description: 'Sur une tâche envoyée : valider la termine, refuser la renvoie à faire avec un motif. Sur une demande de report : accepter décale l\u2019échéance, refuser la garde.' })
  @ApiOkResponse({ type: CompletedTaskDto })
  doReview(@Param('taskId', ParseUUIDPipe) taskId: string, @Body() dto: ReviewTaskDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<CompletedTaskDto> {
    return this.review.execute({ userId: p.userId, bearer: bearerOf(req), taskId, approve: dto.decision === 'approve', comment: dto.comment });
  }

  @Post(':taskId/cancel') @HttpCode(200)
  @ApiOperation({ summary: 'Annuler une tâche à faire (propriétaire ou superviseur)' })
  @ApiOkResponse({ type: TaskDto })
  doCancel(@Param('taskId', ParseUUIDPipe) taskId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<TaskDto> { return this.cancel.execute({ userId: p.userId, bearer: bearerOf(req), taskId }); }

  @Delete(':taskId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une tâche (propriétaire ou superviseur)' })
  async doDelete(@Param('taskId', ParseUUIDPipe) taskId: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.remove.execute({ userId: p.userId, bearer: bearerOf(req), taskId }); }
}
