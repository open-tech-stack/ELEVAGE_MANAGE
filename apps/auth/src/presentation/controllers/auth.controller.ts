import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal, Public } from '@elevage/security';
import { ChangeCodeUseCase } from '../../application/use-cases/change-code.use-case';
import { GetUserUseCase } from '../../application/use-cases/get-user.use-case';
import { LoginUseCase } from '../../application/use-cases/login.use-case';
import { LogoutUseCase } from '../../application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from '../../application/use-cases/refresh-session.use-case';
import { RegisterOwnerUseCase } from '../../application/use-cases/register-owner.use-case';
import { ClientInfo } from '../../application/views';
import { Client } from '../client-info.decorator';
import { AuthResponseDto, ChangeCodeDto, LoginDto, LogoutDto, RefreshDto, RegisterDto, UserResponseDto } from '../dto/auth.dto';
import { ApiErrorDto } from '../dto/error.dto';
import { UserResponseMapper } from '../mappers/user-response.mapper';

@ApiTags('Authentification')
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerOwner: RegisterOwnerUseCase, private readonly login: LoginUseCase, private readonly refresh: RefreshSessionUseCase,
    private readonly logoutUc: LogoutUseCase, private readonly getUser: GetUserUseCase, private readonly changeCode: ChangeCodeUseCase,
  ) {}

  @Public() @Post('register')
  @ApiOperation({ summary: 'Inscription d\u2019un propriétaire', description: 'Crée le compte et ouvre la session.' })
  @ApiResponse({ status: 201, type: AuthResponseDto })
  async register(@Body() dto: RegisterDto, @Client() client: ClientInfo): Promise<AuthResponseDto> {
    return this.registerOwner.execute(dto, client);
  }

  @Public() @Post('login') @HttpCode(200)
  @ApiOperation({ summary: 'Connexion par numéro et code', description: '5 essais faux : compte verrouillé 15 minutes (codes d\u2019erreur INVALID_CREDENTIALS, ACCOUNT_LOCKED, ACCOUNT_BLOCKED).' })
  @ApiOkResponse({ type: AuthResponseDto })
  async signIn(@Body() dto: LoginDto, @Client() client: ClientInfo): Promise<AuthResponseDto> {
    return this.login.execute(dto, client);
  }

  @Public() @Post('refresh') @HttpCode(200)
  @ApiOperation({ summary: 'Renouveler la session', description: 'Le jeton de rafraîchissement est à usage unique : il est remplacé à chaque appel.' })
  @ApiOkResponse({ type: AuthResponseDto })
  async renew(@Body() dto: RefreshDto, @Client() client: ClientInfo): Promise<AuthResponseDto> {
    return this.refresh.execute(dto.refreshToken, client);
  }

  @ApiBearerAuth() @Post('logout') @HttpCode(204)
  @ApiOperation({ summary: 'Se déconnecter (cet appareil ou tous)' })
  @ApiNoContentResponse()
  async logout(@CurrentPrincipal() p: Principal, @Body() dto: LogoutDto): Promise<void> {
    await this.logoutUc.execute({ userId: p.userId, sessionId: p.sessionId, everywhere: dto.everywhere });
  }

  @ApiBearerAuth() @Get('me')
  @ApiOperation({ summary: 'Mon compte' })
  @ApiOkResponse({ type: UserResponseDto })
  async me(@CurrentPrincipal() p: Principal): Promise<UserResponseDto> {
    return UserResponseMapper.toDto(await this.getUser.execute(p.userId));
  }

  @ApiBearerAuth() @Put('code') @HttpCode(204)
  @ApiOperation({ summary: 'Changer mon code', description: 'Les autres appareils sont déconnectés.' })
  @ApiNoContentResponse()
  async updateCode(@CurrentPrincipal() p: Principal, @Body() dto: ChangeCodeDto): Promise<void> {
    await this.changeCode.execute({ userId: p.userId, sessionId: p.sessionId, ...dto });
  }
}
