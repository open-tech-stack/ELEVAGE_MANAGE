import { All, Controller, Req, Res, UseGuards, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from '@elevage/security';
import { RateLimitGuard } from '../rate-limit/rate-limit.guard';
import { ProxyService } from './proxy.service';

/** Attrape tout ce qui n'est pas une route propre à la passerelle et le relaie vers le bon service. */
@ApiExcludeController()
@Public()
@UseGuards(RateLimitGuard)
@Controller({ version: VERSION_NEUTRAL })
export class ProxyController {
  constructor(private readonly proxy: ProxyService) {}
  @All('*path')
  forward(@Req() req: Request, @Res() res: Response): Promise<void> { return this.proxy.handle(req, res); }
}
