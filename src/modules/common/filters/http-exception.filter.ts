// src/modules/common/filters/http-exception.filter.ts
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { Response, Request } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    const correlationId = request.headers['x-correlation-id'] || 'unknown';

    let errorMessage = 'Internal Server Error';
    let errorDetails: string[] = [];

    if (exceptionResponse instanceof Object) {
      const { message } = exceptionResponse as any;
      errorMessage = typeof message === 'string' ? message : exception.message;
      
      if (Array.isArray(message)) {
        errorDetails = message;
      }
    }

    this.logger.error(
      `[${correlationId}] Exception: ${status} - ${errorMessage}`,
      exception.stack,
    );

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      correlationId,
      message: errorMessage,
      errors: errorDetails.length > 0 ? errorDetails : undefined,
    });
  }
}
