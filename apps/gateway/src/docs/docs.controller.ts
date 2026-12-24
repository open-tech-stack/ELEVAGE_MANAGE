import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '@elevage/security';
import { OpenApiAggregator } from './openapi-aggregator.service';

@ApiExcludeController()
@Public()
@Controller({ version: VERSION_NEUTRAL })
export class DocsController {
  constructor(private readonly aggregator: OpenApiAggregator) {}
  /** Hors préfixe /api : voir excludeFromPrefix dans main.ts. */
  @Get('docs-aggregated') aggregated() { return this.aggregator.build(); }
}
