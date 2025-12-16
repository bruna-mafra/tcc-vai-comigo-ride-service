// src/modules/health/services/health.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@infra/db/prisma.service';
import { CacheService } from '@infra/cache/cache.service';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private prisma: PrismaService,
    private cache: CacheService,
  ) {}

  async checkHealth() {
    const checks: any = {
      database: await this.checkDatabase(),
      cache: await this.checkCache(),
    };

    const allHealthy = Object.values(checks).every((check: any) => check.status === 'up');

    return {
      status: allHealthy ? 'up' : 'degraded',
      checks,
    };
  }

  async isReady(): Promise<boolean> {
    try {
      const dbHealthy = await this.checkDatabase();
      const cacheHealthy = await this.checkCache();

      return dbHealthy.status === 'up' && cacheHealthy.status === 'up';
    } catch (error) {
      this.logger.error(`Readiness check failed: ${error.message}`);
      return false;
    }
  }

  private async checkDatabase() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'up', latency: 'ok' };
    } catch (error) {
      this.logger.error(`Database health check failed: ${error.message}`);
      return { status: 'down', error: error.message };
    }
  }

  private async checkCache() {
    try {
      const isConnected = this.cache.isConnected();
      if (!isConnected) {
        return { status: 'down', error: 'Redis not connected' };
      }
      return { status: 'up', latency: 'ok' };
    } catch (error) {
      this.logger.error(`Cache health check failed: ${error.message}`);
      return { status: 'down', error: error.message };
    }
  }
}
