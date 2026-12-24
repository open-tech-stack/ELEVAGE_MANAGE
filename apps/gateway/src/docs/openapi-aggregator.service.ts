import { Inject, Injectable, Logger } from '@nestjs/common';
import { ServiceResolver } from '@elevage/discovery';
import { GATEWAY_CONFIG, GatewayConfig } from '../config/gateway.config';
import { RouteTable } from '../routing/route-table';

type Json = Record<string, unknown>;
interface OpenApiDoc { openapi?: string; info?: Json; paths?: Json; components?: { schemas?: Json; securitySchemes?: Json }; tags?: Array<{ name: string }> }

/** Assemble la documentation de tous les services joignables en un seul document Swagger. Un service arrêté disparaît de la doc, sans la casser. */
@Injectable()
export class OpenApiAggregator {
  private readonly logger = new Logger('OpenApi');
  private cache?: { at: number; doc: Json };
  constructor(private readonly routes: RouteTable, private readonly resolver: ServiceResolver, @Inject(GATEWAY_CONFIG) private readonly config: GatewayConfig) {}

  async build(): Promise<Json> {
    if (this.cache && Date.now() - this.cache.at < this.config.DOCS_CACHE_SECONDS * 1000) return this.cache.doc;
    const paths: Json = {}; const schemas: Json = {}; const security: Json = {}; const tags = new Map<string, { name: string }>();
    const missing: string[] = [];
    await Promise.all(this.routes.services.map(async (service) => {
      try {
        const instance = await this.resolver.resolve(service);
        const res = await fetch(`${instance.url}/docs-json`, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const doc = (await res.json()) as OpenApiDoc;
        Object.assign(paths, doc.paths); Object.assign(schemas, doc.components?.schemas); Object.assign(security, doc.components?.securitySchemes);
        doc.tags?.forEach((t) => tags.set(t.name, t));
      } catch (e) { missing.push(service); this.logger.warn(`Documentation de « ${service} » indisponible : ${(e as Error).message}`); }
    }));
    const doc: Json = {
      openapi: '3.0.0',
      info: { title: 'Élevage Manager : API', version: '1.0', description: `Documentation assemblée depuis les services en ligne.${missing.length ? ` Indisponibles : ${missing.join(', ')}.` : ''}` },
      tags: [...tags.values()], paths, components: { schemas, securitySchemes: security },
    };
    this.cache = { at: Date.now(), doc };
    return doc;
  }
}
