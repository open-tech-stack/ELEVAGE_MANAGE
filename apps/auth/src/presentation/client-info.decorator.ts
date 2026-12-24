import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { ClientInfo } from '../application/views';

/** Adresse IP (transmise par la passerelle) et navigateur de l'appelant. */
export const Client = createParamDecorator((_: unknown, ctx: ExecutionContext): ClientInfo => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
  return { ip: forwarded || req.ip || null, userAgent: req.header('user-agent') ?? null };
});
