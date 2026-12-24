import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { CreateOwnerUseCase } from '../../application/use-cases/create-owner.use-case';
import { GetUserUseCase } from '../../application/use-cases/get-user.use-case';
import { ListUsersUseCase } from '../../application/use-cases/list-users.use-case';
import { BlockUserUseCase, FlagUserUseCase, ResetCodeUseCase, UnblockUserUseCase } from '../../application/use-cases/moderate-user.use-cases';
import { UserResponseDto } from '../dto/auth.dto';
import { ApiErrorDto } from '../dto/error.dto';
import { BlockUserDto, CreateOwnerDto, FlagUserDto, IssuedCodeResponseDto, ListUsersQueryDto, UserPageResponseDto } from '../dto/users-admin.dto';
import { UserResponseMapper } from '../mappers/user-response.mapper';

const STAFF = [PlatformRole.Support];

/** Console Open Numeric : gestion et modération des comptes. SUPER_ADMIN passe toujours ; SUPPORT peut agir sur les comptes de ferme. */
@ApiTags('Utilisateurs (Open Numeric)')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('users')
export class UsersAdminController {
  constructor(
    private readonly list: ListUsersUseCase, private readonly get: GetUserUseCase, private readonly createOwner: CreateOwnerUseCase,
    private readonly block: BlockUserUseCase, private readonly unblock: UnblockUserUseCase, private readonly flag: FlagUserUseCase, private readonly reset: ResetCodeUseCase,
  ) {}

  @Get() @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Lister les comptes (recherche, filtres, pagination)' })
  @ApiOkResponse({ type: UserPageResponseDto })
  async search(@Query() q: ListUsersQueryDto): Promise<UserPageResponseDto> {
    return UserResponseMapper.toPage(await this.list.execute({ q: q.q, status: q.status, suspicious: q.suspicious, platformRole: q.platformRole }, { page: q.page, pageSize: q.pageSize }));
  }

  @Get(':id') @PlatformRoles(PlatformRole.Support, PlatformRole.Finance, PlatformRole.Content)
  @ApiOperation({ summary: 'Détail d\u2019un compte' })
  @ApiOkResponse({ type: UserResponseDto })
  async one(@Param('id', ParseUUIDPipe) id: string): Promise<UserResponseDto> { return UserResponseMapper.toDto(await this.get.execute(id)); }

  @Post('owners') @PlatformRoles(...STAFF)
  @ApiOperation({ summary: 'Créer un compte propriétaire', description: 'Le code est généré, envoyé par SMS (simulé) et renvoyé une seule fois ici.' })
  @ApiResponse({ status: 201, type: IssuedCodeResponseDto })
  async create(@Body() dto: CreateOwnerDto, @CurrentPrincipal() p: Principal): Promise<IssuedCodeResponseDto> {
    return UserResponseMapper.toIssued(await this.createOwner.execute({ ...dto, actorId: p.userId }));
  }

  @Post(':id/block') @HttpCode(200) @PlatformRoles(...STAFF)
  @ApiOperation({ summary: 'Bloquer un compte', description: 'Motif obligatoire. Les sessions sont coupées immédiatement.' })
  @ApiOkResponse({ type: UserResponseDto })
  async doBlock(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BlockUserDto, @CurrentPrincipal() p: Principal): Promise<UserResponseDto> {
    return UserResponseMapper.toDto(await this.block.execute({ userId: id, reason: dto.reason, actor: p }));
  }

  @Post(':id/unblock') @HttpCode(200) @PlatformRoles(...STAFF)
  @ApiOperation({ summary: 'Réactiver un compte', description: 'Un nouveau code est généré et renvoyé une seule fois.' })
  @ApiOkResponse({ type: IssuedCodeResponseDto })
  async doUnblock(@Param('id', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal): Promise<IssuedCodeResponseDto> {
    return UserResponseMapper.toIssued(await this.unblock.execute({ userId: id, actor: p }));
  }

  @Post(':id/suspicious') @HttpCode(200) @PlatformRoles(...STAFF)
  @ApiOperation({ summary: 'Marquer ou démarquer un compte suspect' })
  @ApiOkResponse({ type: UserResponseDto })
  async doFlag(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FlagUserDto, @CurrentPrincipal() p: Principal): Promise<UserResponseDto> {
    return UserResponseMapper.toDto(await this.flag.execute({ userId: id, suspicious: dto.suspicious, actor: p }));
  }

  @Post(':id/code') @HttpCode(200) @PlatformRoles(...STAFF)
  @ApiOperation({ summary: 'Générer un nouveau code', description: 'Les sessions existantes sont coupées.' })
  @ApiOkResponse({ type: IssuedCodeResponseDto })
  async doReset(@Param('id', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal): Promise<IssuedCodeResponseDto> {
    return UserResponseMapper.toIssued(await this.reset.execute({ userId: id, actor: p }));
  }
}
