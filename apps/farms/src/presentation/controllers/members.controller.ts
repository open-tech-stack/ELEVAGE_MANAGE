import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { AddMemberUseCase, ListMembersUseCase, RemoveMemberUseCase, ResetMemberCodeUseCase, UpdateMemberUseCase } from '../../application/use-cases/member.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { AddMemberDto, AddedMemberDto, MemberDto, ResetMemberCodeResultDto, UpdateMemberDto } from '../dto/farms.dto';

@ApiTags('Équipe')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('farms/:farmId/members')
export class MembersController {
  constructor(private readonly add: AddMemberUseCase, private readonly update: UpdateMemberUseCase, private readonly remove: RemoveMemberUseCase, private readonly list: ListMembersUseCase, private readonly resetCode: ResetMemberCodeUseCase) {}

  @Post()
  @ApiOperation({ summary: 'Ajouter un superviseur ou un agent avec sa rémunération (propriétaire)', description: 'Crée le compte si le numéro est nouveau : le code d\u2019accès est renvoyé une seule fois. Limites de la formule comptées sur toutes les fermes du propriétaire.' })
  @ApiCreatedResponse({ type: AddedMemberDto })
  doAdd(@Param('farmId', ParseUUIDPipe) farmId: string, @Body() dto: AddMemberDto, @CurrentPrincipal() p: Principal): Promise<AddedMemberDto> { return this.add.execute({ ownerId: p.userId, farmId, ...dto }); }

  @Get()
  @ApiOperation({ summary: 'Équipe de la ferme', description: 'Propriétaire : tout, avec rémunérations. Superviseur : sans rémunérations. Agent : lui seul.' })
  @ApiOkResponse({ type: [MemberDto] })
  doList(@Param('farmId', ParseUUIDPipe) farmId: string, @CurrentPrincipal() p: Principal): Promise<MemberDto[]> { return this.list.execute({ farmId, userId: p.userId }); }

  @Patch(':memberId')
  @ApiOperation({ summary: 'Modifier rôle, périmètre, rémunération ou accès d\u2019un membre (propriétaire)' })
  @ApiOkResponse({ type: MemberDto })
  doUpdate(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('memberId', ParseUUIDPipe) memberId: string, @Body() dto: UpdateMemberDto, @CurrentPrincipal() p: Principal): Promise<MemberDto> {
    return this.update.execute({ ownerId: p.userId, farmId, memberId, ...dto });
  }

  @Post(':memberId/reset-code') @HttpCode(200)
  @ApiOperation({ summary: 'Donner un nouveau code à un membre (propriétaire)', description: 'Pour un compte que vous avez fait créer. Le code est renvoyé une seule fois ; les anciennes sessions du membre sont coupées et il doit changer son code à la connexion.' })
  @ApiOkResponse({ type: ResetMemberCodeResultDto })
  doResetCode(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('memberId', ParseUUIDPipe) memberId: string, @CurrentPrincipal() p: Principal): Promise<ResetMemberCodeResultDto> { return this.resetCode.execute({ ownerId: p.userId, farmId, memberId }); }

  @Delete(':memberId') @HttpCode(204)
  @ApiOperation({ summary: 'Retirer un membre de la ferme (propriétaire)' })
  async doRemove(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('memberId', ParseUUIDPipe) memberId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.remove.execute({ ownerId: p.userId, farmId, memberId }); }
}
