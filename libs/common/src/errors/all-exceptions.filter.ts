import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError, ErrorCode } from '@elevage/contracts';
import { DomainError } from './domain-error';
import { RequestContextStore } from '../context/request-context';

const CODE_BY_STATUS: Record<number, string> = {
  400: ErrorCode.Validation, 401: ErrorCode.Unauthorized, 403: ErrorCode.Forbidden, 404: ErrorCode.NotFound,
  409: ErrorCode.Conflict, 429: ErrorCode.RateLimited, 503: ErrorCode.ServiceUnavailable,
};

/** Une seule forme d'erreur pour tous les services (contrat ApiError). */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request>();
    const body = this.toApiError(exception, req);
    if (body.statusCode >= 500) this.logger.error({ err: exception, path: req.url }, body.message);
    if (body.code === ErrorCode.RateLimited) res.setHeader('Retry-After', '60');
    res.status(body.statusCode).json(body);
  }

  private toApiError(exception: unknown, req: Request): ApiError {
    const base = { path: req.originalUrl ?? req.url, timestamp: new Date().toISOString(), correlationId: RequestContextStore.correlationId() };
    if (exception instanceof DomainError) {
      return { ...base, statusCode: exception.status, code: exception.code, message: exception.message, details: exception.details };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const obj = typeof raw === 'string' ? { message: raw } : (raw as Record<string, unknown>);
      const messages = obj.message;
      const message = Array.isArray(messages) ? 'Données invalides' : String(messages ?? exception.message);
      return { ...base, statusCode: status, code: (obj.code as string) ?? CODE_BY_STATUS[status] ?? ErrorCode.Internal, message, details: Array.isArray(messages) ? messages : obj.details };
    }
    return { ...base, statusCode: 500, code: ErrorCode.Internal, message: 'Erreur interne' };
  }
}
