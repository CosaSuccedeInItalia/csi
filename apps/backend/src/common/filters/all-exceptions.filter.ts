import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { errorMessage, sanitize } from '../sanitize';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  timestamp: string;
  path: string;
}

function requestPath(request: Request): string {
  if (typeof request.path === 'string' && request.path.length > 0) {
    return request.path;
  }
  const url = request.url ?? '';
  const query = url.indexOf('?');
  return query === -1 ? url : url.slice(0, query);
}

function errorPhrase(status: number): string {
  const name = HttpStatus[status];
  if (typeof name !== 'string') {
    return 'Error';
  }
  return name
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function exceptionMessage(exception: unknown): string | string[] {
  if (exception instanceof HttpException) {
    const response = exception.getResponse();
    if (typeof response === 'string') {
      return sanitize(response);
    }
    if (typeof response === 'object' && response !== null && 'message' in response) {
      const message = (response as { message?: unknown }).message;
      if (typeof message === 'string') {
        return sanitize(message);
      }
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
        return message.map((item) => sanitize(item));
      }
    }
    return sanitize(exception.message);
  }
  return 'Internal server error';
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const path = requestPath(request);
    const detail = `${request.method} ${path} -> ${status}: ${errorMessage(exception)}`;
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(detail, exception instanceof Error ? exception.stack : undefined);
    } else {
      this.logger.warn(detail);
    }

    const body: ErrorBody = {
      statusCode: status,
      error: errorPhrase(status),
      message: exceptionMessage(exception),
      timestamp: new Date().toISOString(),
      path,
    };

    response.status(status).json(body);
  }
}
