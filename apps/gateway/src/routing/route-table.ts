import { z } from 'zod';
import { ServiceName } from '@elevage/contracts';

const endpoint = z.object({ method: z.string().transform((m) => m.toUpperCase()), path: z.string() });

/** Une règle de routage : le premier segment de l'URL désigne le service qui répond. */
export const routeSchema = z.object({
  /** Premiers segments d'URL (après /api/v1/). */
  prefixes: z.array(z.string().min(1)).min(1),
  service: z.string().min(1),
  /** Routes sans jeton. Tout le reste exige un jeton valide dès la passerelle. */
  public: z.array(endpoint).default([]),
  /** Limites plus strictes que la limite générale (par adresse IP). */
  rateLimits: z.array(endpoint.extend({ limit: z.number().int().min(1), windowSeconds: z.number().int().min(1) })).default([]),
});
export type RouteRule = z.infer<typeof routeSchema>;

/** Table par défaut. Ajouter un service = ajouter une ligne (ou fournir GATEWAY_ROUTES), sans toucher au code. */
export const DEFAULT_ROUTES: RouteRule[] = [
  {
    prefixes: ['auth', 'users'], service: ServiceName.Auth,
    public: [{ method: 'POST', path: 'auth/register' }, { method: 'POST', path: 'auth/login' }, { method: 'POST', path: 'auth/refresh' }],
    rateLimits: [{ method: 'POST', path: 'auth/login', limit: 10, windowSeconds: 60 }, { method: 'POST', path: 'auth/register', limit: 5, windowSeconds: 60 }, { method: 'POST', path: 'auth/refresh', limit: 30, windowSeconds: 60 }],
  },
  {
    // « internal » n'est volontairement pas routé : réservé au service à service.
    prefixes: ['plans', 'payments', 'subscriptions'], service: ServiceName.Billing,
    public: [{ method: 'GET', path: 'plans' }],
    rateLimits: [{ method: 'POST', path: 'payments/declarations', limit: 10, windowSeconds: 60 }],
  },
  { prefixes: ['farms'], service: ServiceName.Farms, public: [], rateLimits: [] },
  { prefixes: ['tasks'], service: ServiceName.Tasks, public: [], rateLimits: [] },
  { prefixes: ['health'], service: ServiceName.Health, public: [], rateLimits: [] },
  { prefixes: ['finance'], service: ServiceName.Finance, public: [], rateLimits: [] },
  { prefixes: ['content'], service: ServiceName.Content, public: [], rateLimits: [] },
  { prefixes: ['notifications'], service: ServiceName.Notifications, public: [], rateLimits: [] },
  { prefixes: ['production'], service: ServiceName.Production, public: [], rateLimits: [] },
  { prefixes: ['media'], service: ServiceName.Media, public: [], rateLimits: [{ method: 'POST', path: 'media', limit: 30, windowSeconds: 60 }] },
  { prefixes: ['analytics'], service: ServiceName.Analytics, public: [], rateLimits: [] },
  { prefixes: ['ai'], service: ServiceName.AiGateway, public: [], rateLimits: [{ method: 'POST', path: 'ai/chat', limit: 20, windowSeconds: 60 }] },
];

export function parseRoutes(raw?: string): RouteRule[] {
  if (!raw) return DEFAULT_ROUTES;
  return z.array(routeSchema).parse(JSON.parse(raw));
}

export interface MatchedRoute { rule: RouteRule; /** Chemin après la version, sans paramètres : « auth/login ». */ rest: string; version: string; isPublic: boolean; rateLimit?: { limit: number; windowSeconds: number; key: string } }

export class RouteTable {
  constructor(private readonly rules: RouteRule[]) {}
  get services(): string[] { return [...new Set(this.rules.map((r) => r.service))]; }

  match(method: string, pathname: string): MatchedRoute | null {
    const m = /^\/api\/(v\d+)\/(.+?)\/?$/.exec(pathname);
    if (!m) return null;
    const [, version, rest] = m;
    const first = rest.split('/')[0];
    const rule = this.rules.find((r) => r.prefixes.includes(first));
    if (!rule) return null;
    const same = (e: { method: string; path: string }) => e.method === method.toUpperCase() && e.path === rest;
    const limit = rule.rateLimits.find(same);
    return { rule, rest, version, isPublic: rule.public.some(same), rateLimit: limit && { limit: limit.limit, windowSeconds: limit.windowSeconds, key: `${method}:${limit.path}` } };
  }
}
