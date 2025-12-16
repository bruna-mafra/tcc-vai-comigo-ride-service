// src/modules/rides/rides.module.ts
import { Module } from '@nestjs/common';
import { DatabaseModule } from '@infra/db/database.module';
import { CacheModule } from '@infra/cache/cache.module';
import { KafkaModule } from '@infra/kafka/kafka.module';
import { CommonModule } from '@modules/common/common.module';
import { RideService } from './services/ride.service';
import { RideRepository } from './repositories/ride.repository';
import { RidesController } from './controllers/rides.controller';

@Module({
  imports: [DatabaseModule, CacheModule, KafkaModule, CommonModule],
  providers: [RideService, RideRepository],
  controllers: [RidesController],
  exports: [RideService, RideRepository],
})
export class RidesModule {}
