// src/modules/reservations/reservations.module.ts
import { Module } from '@nestjs/common';
import { DatabaseModule } from '@infra/db/database.module';
import { CacheModule } from '@infra/cache/cache.module';
import { KafkaModule } from '@infra/kafka/kafka.module';
import { CommonModule } from '@modules/common/common.module';
import { RidesModule } from '@modules/rides/rides.module';
import { ReservationService } from './services/reservation.service';
import { ReservationRepository } from './repositories/reservation.repository';
import { ReservationsController } from './controllers/reservations.controller';

@Module({
  imports: [DatabaseModule, CacheModule, KafkaModule, CommonModule, RidesModule],
  providers: [ReservationService, ReservationRepository],
  controllers: [ReservationsController],
  exports: [ReservationService, ReservationRepository],
})
export class ReservationsModule {}
