import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { memoryStorage } from 'multer';
import { Principal } from '@elevage/contracts';
import { CurrentPrincipal } from '@elevage/security';
import { MEDIA_CONFIG, MediaConfig } from '../../config/media.config';
import { DeleteMediaUseCase, DownloadMediaUseCase, GetMediaUseCase, ListMediaUseCase, UploadMediaUseCase } from '../../application/use-cases/media.use-cases';
import { ApiErrorDto } from '../dto/error.dto';
import { ListMediaQueryDto, MediaDto, MediaPageDto, UploadBodyDto, UploadMediaDto } from '../dto/media.dto';

const bearerOf = (req: Request): string => (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');

/** Limite dure de Multer : la plus grande taille autorisée (la vidéo). La limite exacte par type est vérifiée ensuite. */
export const uploadInterceptor = (maxMb: number) => FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } });

@ApiTags('Fichiers')
@ApiBearerAuth()
@ApiResponse({ status: '4XX', type: ApiErrorDto })
@Controller('media')
export class MediaController {
  constructor(
    private readonly upload: UploadMediaUseCase, private readonly get: GetMediaUseCase, private readonly download: DownloadMediaUseCase, private readonly list: ListMediaUseCase,
    private readonly remove: DeleteMediaUseCase, @Inject(MEDIA_CONFIG) _config: MediaConfig,
  ) { void _config; }

  @Post()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 100 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Envoyer un fichier (image, PDF, document, vidéo)', description: 'Formulaire `multipart/form-data` avec le champ `file`. Le type réel est reconnu à partir du contenu. Écriture refusée si l\u2019abonnement n\u2019est pas actif.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' }, farmId: { type: 'string', format: 'uuid' }, purpose: { type: 'string' }, refType: { type: 'string' }, refId: { type: 'string' } } } })
  @ApiCreatedResponse({ type: MediaDto })
  doUpload(@UploadedFile() file: { buffer: Buffer; originalname: string } | undefined, @Body() dto: UploadMediaDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<MediaDto> {
    return this.upload.execute({ principal: p, bearer: bearerOf(req), file, ...dto });
  }

  @Get()
  @ApiOperation({ summary: 'Fichiers d\u2019une ferme, ou de la plateforme', description: 'Avec `farmId` : fichiers de la ferme (un agent ne voit que les siens, sauf pour une pièce jointe d\u2019une tâche ou d\u2019un incident). Sans : `purpose` = GUIDE, PARTNER ou ANNOUNCEMENT.' })
  @ApiOkResponse({ type: MediaPageDto })
  doList(@Query() q: ListMediaQueryDto, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<MediaPageDto> {
    return this.list.execute({ principal: p, bearer: bearerOf(req), query: { farmId: q.farmId, refType: q.refType, refId: q.refId, purpose: q.purpose, kind: q.kind }, page: { page: q.page, pageSize: q.pageSize } });
  }

  @Get(':mediaId')
  @ApiOperation({ summary: 'Détail d\u2019un fichier' })
  @ApiOkResponse({ type: MediaDto })
  one(@Param('mediaId', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<MediaDto> { return this.get.execute({ principal: p, bearer: bearerOf(req), id }); }

  @Get(':mediaId/content')
  @ApiOperation({ summary: 'Contenu du fichier', description: 'Le fichier est privé : il n\u2019est servi qu\u2019avec un jeton valide et le droit de voir sa ferme.' })
  @ApiProduces('application/octet-stream')
  async content(@Param('mediaId', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal, @Req() req: Request, @Res() res: Response): Promise<void> {
    const f = await this.download.execute({ principal: p, bearer: bearerOf(req), id });
    const inline = f.contentType.startsWith('image/') || f.contentType.startsWith('video/') || f.contentType === 'application/pdf';
    res.setHeader('Content-Type', f.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    if (f.size !== undefined) res.setHeader('Content-Length', String(f.size));
    f.stream.on('error', () => res.destroy());
    f.stream.pipe(res);
  }

  @Delete(':mediaId') @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer un fichier (son auteur ou un responsable)' })
  async doDelete(@Param('mediaId', ParseUUIDPipe) id: string, @CurrentPrincipal() p: Principal, @Req() req: Request): Promise<void> { await this.remove.execute({ principal: p, bearer: bearerOf(req), id }); }
}
export { UploadBodyDto };
