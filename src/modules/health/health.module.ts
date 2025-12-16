// src/modules/health/health.module.ts
import { Module } from '@nestjs/common';
import { DatabaseModule } from '@infra/db/database.module';
import { CacheModule } from '@infra/cache/cache.module';
import { HealthService } from './services/health.service';
import { HealthController } from './controllers/health.controller';

@Module({
  imports: [DatabaseModule, CacheModule],
  providers: [HealthService],
  controllers: [HealthController],
})
export class HealthModule {}
