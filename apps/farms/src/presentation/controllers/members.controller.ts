import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { AddMemberUseCase, ListMembersUseCase, RemoveMemberUseCase, UpdateMemberUseCase } from '../../application/use-cases/member.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { AddMemberDto, AddedMemberDto, MemberDto, UpdateMemberDto } from '../dto/farms.dto';

@ApiTags('Équipe')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('farms/:farmId/members')
export class MembersController {
  constructor(private readonly add: AddMemberUseCase, private readonly update: UpdateMemberUseCase, private readonly remove: RemoveMemberUseCase, private readonly list: ListMembersUseCase) {}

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

  @Delete(':memberId') @HttpCode(204)
  @ApiOperation({ summary: 'Retirer un membre de la ferme (propriétaire)' })
  async doRemove(@Param('farmId', ParseUUIDPipe) farmId: string, @Param('memberId', ParseUUIDPipe) memberId: string, @CurrentPrincipal() p: Principal): Promise<void> { await this.remove.execute({ ownerId: p.userId, farmId, memberId }); }
}
