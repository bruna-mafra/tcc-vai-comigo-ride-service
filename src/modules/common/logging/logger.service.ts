// src/modules/common/logging/logger.service.ts
import { Injectable, Logger as NestLogger, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Request } from 'express';
import { Inject } from '@nestjs/common';

@Injectable({ scope: Scope.REQUEST })
export class LoggerService {
  private logger: NestLogger;
  private correlationId: string;

  constructor(@Inject(REQUEST) private request: Request) {
    this.correlationId = (request.headers['x-correlation-id'] as string) || 'unknown';
    this.logger = new NestLogger();
  }

  log(message: string, context?: string) {
    this.logger.log(`[${this.correlationId}] ${message}`, context);
  }

  error(message: string, trace?: string, context?: string) {
    this.logger.error(`[${this.correlationId}] ${message}`, trace, context);
  }

  warn(message: string, context?: string) {
    this.logger.warn(`[${this.correlationId}] ${message}`, context);
  }

  debug(message: string, context?: string) {
    this.logger.debug(`[${this.correlationId}] ${message}`, context);
  }

  verbose(message: string, context?: string) {
    this.logger.verbose(`[${this.correlationId}] ${message}`, context);
  }

  getCorrelationId(): string {
    return this.correlationId;
  }
}
