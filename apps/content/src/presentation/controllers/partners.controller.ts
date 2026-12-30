import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlatformRole, Principal } from '@elevage/contracts';
import { CurrentPrincipal, PlatformRoles } from '@elevage/security';
import { ContactPartnerUseCase, CreatePartnerUseCase, DeletePartnerUseCase, ListPartnersUseCase, PartnerView, UpdatePartnerUseCase } from '../../application/use-cases/partner.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { CreatePartnerDto, ListPartnersQueryDto, UpdatePartnerDto } from '../dto/content.dto';

const isStaff = (p: Principal): boolean => p.platformRole === PlatformRole.SuperAdmin || p.platformRole === PlatformRole.Content;

@ApiTags('Partenaires')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('content/partners')
export class PartnersController {
  constructor(
    private readonly list: ListPartnersUseCase, private readonly create: CreatePartnerUseCase, private readonly update: UpdatePartnerUseCase,
    private readonly remove: DeletePartnerUseCase, private readonly contact: ContactPartnerUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Annuaire des partenaires', description: 'Fournisseurs et acheteurs visibles, sans numéro de téléphone : il se demande avec `contact`. Open Numeric voit tout, avec les conditions commerciales.' })
  @ApiOkResponse({ description: 'Liste de partenaires' })
  doList(@Query() q: ListPartnersQueryDto, @CurrentPrincipal() p: Principal): Promise<PartnerView[]> { return this.list.execute({ staff: isStaff(p), kind: q.kind, species: q.species }); }

  @Post(':partnerId/contact') @HttpCode(200)
  @ApiOperation({ summary: 'Demander le contact d\u2019un partenaire', description: 'Renvoie le téléphone et compte la mise en relation. Aucun paiement ne passe par la plateforme.' })
  @ApiOkResponse({ description: 'Nom et téléphone du partenaire' })
  doContact(@Param('partnerId', ParseUUIDPipe) partnerId: string): Promise<{ id: string; name: string; phone: string }> { return this.contact.execute(partnerId); }

  @Post() @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Ajouter un partenaire', description: 'Rôle Contenu Open Numeric.' })
  @ApiCreatedResponse({ description: 'Partenaire créé' })
  doCreate(@Body() dto: CreatePartnerDto): Promise<PartnerView> { return this.create.execute(dto); }

  @Patch(':partnerId') @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Modifier un partenaire', description: 'Y compris masquer ou afficher dans l\u2019annuaire.' })
  @ApiOkResponse({ description: 'Partenaire modifié' })
  doUpdate(@Param('partnerId', ParseUUIDPipe) partnerId: string, @Body() dto: UpdatePartnerDto): Promise<PartnerView> { return this.update.execute({ partnerId, ...dto }); }

  @Delete(':partnerId') @HttpCode(204) @PlatformRoles(PlatformRole.Content)
  @ApiOperation({ summary: 'Supprimer un partenaire' })
  async doDelete(@Param('partnerId', ParseUUIDPipe) partnerId: string): Promise<void> { await this.remove.execute(partnerId); }
}
