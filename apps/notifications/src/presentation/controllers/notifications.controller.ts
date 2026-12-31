import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import {
  AnnouncementAdminUseCases, DeleteNotificationUseCase, ListActiveAnnouncementsUseCase, ListNotificationsUseCase, ListSmsUseCase, MarkAllReadUseCase, MarkAnnouncementReadUseCase,
  MarkNotificationReadUseCase, PreferencesUseCase, UnreadCountUseCase,
} from '../../application/use-cases/notification.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import {
  AnnouncementDto, AnnouncementPageDto, CreateAnnouncementDto, ListNotificationsQueryDto, ListSmsQueryDto, NotificationDto, NotificationPageDto, PreferencesDto, SetPreferencesDto, SmsPageDto,
  UnreadCountDto, UpdateAnnouncementDto, UpdatedDto, UserAnnouncementDto,
} from '../dto/notifications.dto';
import { PageQueryDto } from '@elevage/common';

const date = (v?: string | null): Date | null | undefined => (v === undefined ? undefined : v === null ? null : new Date(v));

@ApiTags('Notifications')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly list: ListNotificationsUseCase, private readonly unread: UnreadCountUseCase, private readonly markRead: MarkNotificationReadUseCase, private readonly markAll: MarkAllReadUseCase,
    private readonly remove: DeleteNotificationUseCase, private readonly prefs: PreferencesUseCase, private readonly active: ListActiveAnnouncementsUseCase, private readonly readAnnouncement: MarkAnnouncementReadUseCase,
    private readonly admin: AnnouncementAdminUseCases, private readonly sms: ListSmsUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Mes notifications', description: 'Du plus récent au plus ancien. `unread=true` pour les non lues.' })
  @ApiOkResponse({ type: NotificationPageDto })
  doList(@Query() q: ListNotificationsQueryDto, @CurrentPrincipal() p: Principal): Promise<NotificationPageDto> { return this.list.execute({ userId: p.userId, unread: q.unread, page: { page: q.page, pageSize: q.pageSize } }); }

  @Get('unread-count')
  @ApiOperation({ summary: 'Pastille : notifications et annonces non lues' })
  @ApiOkResponse({ type: UnreadCountDto })
  doUnread(@CurrentPrincipal() p: Principal): Promise<UnreadCountDto> { return this.unread.execute({ userId: p.userId }); }

  @Post('read-all') @HttpCode(200)
  @ApiOperation({ summary: 'Marquer toutes mes notifications comme lues' })
  @ApiOkResponse({ type: UpdatedDto })
  doReadAll(@CurrentPrincipal() p: Principal): Promise<UpdatedDto> { return this.markAll.execute({ userId: p.userId }); }

  @Get('preferences')
  @ApiOperation({ summary: 'Mes préférences', description: 'Seuls les SMS importants (paiement, abonnement) dépendent de ce réglage ; actif par défaut.' })
  @ApiOkResponse({ type: PreferencesDto })
  doGetPrefs(@CurrentPrincipal() p: Principal): Promise<PreferencesDto> { return this.prefs.get(p.userId); }

  @Put('preferences')
  @ApiOperation({ summary: 'Changer mes préférences' })
  @ApiOkResponse({ type: PreferencesDto })
  doSetPrefs(@Body() dto: SetPreferencesDto, @CurrentPrincipal() p: Principal): Promise<PreferencesDto> { return this.prefs.set(p.userId, dto.sms); }

  @Get('announcements')
  @ApiOperation({ summary: 'Annonces d\u2019Open Numeric en cours', description: 'Avec l\u2019indicateur « lue » pour l\u2019utilisateur.' })
  @ApiOkResponse({ type: [UserAnnouncementDto] })
  doActive(@CurrentPrincipal() p: Principal): Promise<UserAnnouncementDto[]> { return this.active.execute({ userId: p.userId }); }

  @Post('announcements/:announcementId/read') @HttpCode(204)
  @ApiOperation({ summary: 'Marquer une annonce comme lue' })
  async doReadAnnouncement(@Param('announcementId', ParseUUIDPipe) announcementId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.readAnnouncement.execute({ userId: p.userId, announcementId }); }

  // --- Open Numeric ---
  @Get('admin/announcements') @PlatformRoles(PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Toutes les annonces (Open Numeric)' })
  @ApiOkResponse({ type: AnnouncementPageDto })
  doAdminList(@Query() q: PageQueryDto): Promise<AnnouncementPageDto> { return this.admin.list({ page: q.page, pageSize: q.pageSize }); }

  @Post('admin/announcements') @PlatformRoles(PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Publier une annonce à tous les utilisateurs (Open Numeric)', description: 'Visible entre `startsAt` (maintenant par défaut) et `endsAt` (sans fin par défaut).' })
  @ApiCreatedResponse({ type: AnnouncementDto })
  doCreate(@Body() dto: CreateAnnouncementDto, @CurrentPrincipal() p: Principal): Promise<AnnouncementDto> {
    return this.admin.create({ userId: p.userId, title: dto.title, body: dto.body, level: dto.level, kind: dto.kind, audience: dto.audience, startsAt: date(dto.startsAt) as Date | undefined, endsAt: date(dto.endsAt) });
  }

  @Patch('admin/announcements/:announcementId') @PlatformRoles(PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Modifier une annonce (Open Numeric)' })
  @ApiOkResponse({ type: AnnouncementDto })
  doUpdate(@Param('announcementId', ParseUUIDPipe) announcementId: string, @Body() dto: UpdateAnnouncementDto): Promise<AnnouncementDto> {
    return this.admin.update({ announcementId, title: dto.title, body: dto.body, level: dto.level, kind: dto.kind, audience: dto.audience, startsAt: date(dto.startsAt) as Date | undefined, endsAt: date(dto.endsAt) });
  }

  @Delete('admin/announcements/:announcementId') @HttpCode(204) @PlatformRoles(PlatformRole.Support, PlatformRole.Content)
  @ApiOperation({ summary: 'Supprimer une annonce (Open Numeric)' })
  async doRemoveAnnouncement(@Param('announcementId', ParseUUIDPipe) announcementId: string): Promise<void> { await this.admin.remove(announcementId); }

  @Get('admin/sms') @PlatformRoles(PlatformRole.Support)
  @ApiOperation({ summary: 'Boîte d\u2019envoi des SMS (Open Numeric)', description: 'SENT : envoyé (ou simulé), FAILED : échec du fournisseur, SKIPPED : préférence désactivée, compte introuvable ou bloqué.' })
  @ApiOkResponse({ type: SmsPageDto })
  doSms(@Query() q: ListSmsQueryDto): Promise<SmsPageDto> { return this.sms.execute({ status: q.status, userId: q.userId, page: { page: q.page, pageSize: q.pageSize } }); }

  // --- Une notification (routes avec identifiant en dernier) ---
  @Post(':notificationId/read') @HttpCode(200)
  @ApiOperation({ summary: 'Marquer une notification comme lue' })
  @ApiOkResponse({ type: NotificationDto })
  doRead(@Param('notificationId', ParseUUIDPipe) notificationId: string, @CurrentPrincipal() p: Principal): Promise<NotificationDto> { return this.markRead.execute({ userId: p.userId, notificationId }); }

  @Delete(':notificationId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une notification' })
  async doDelete(@Param('notificationId', ParseUUIDPipe) notificationId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.remove.execute({ userId: p.userId, notificationId }); }
}
