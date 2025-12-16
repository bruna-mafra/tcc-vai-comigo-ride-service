// src/modules/health/controllers/health.controller.ts
import { Controller, Get, HttpStatus } from '@nestjs/common';
import { HealthService } from '../services/health.service';

@Controller('health')
export class HealthController {
  constructor(private healthService: HealthService) {}

  @Get()
  async check() {
    const health = await this.healthService.checkHealth();

    return {
      statusCode: HttpStatus.OK,
      timestamp: new Date().toISOString(),
      ...health,
    };
  }

  @Get('ready')
  async readiness() {
    const ready = await this.healthService.isReady();

    return {
      statusCode: ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE,
      timestamp: new Date().toISOString(),
      ready,
    };
  }
}
