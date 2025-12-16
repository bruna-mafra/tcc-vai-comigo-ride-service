// src/app.module.ts
import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { configuration } from '@config/configuration';
import { DatabaseModule } from '@infra/db/database.module';
import { CacheModule } from '@infra/cache/cache.module';
import { KafkaModule } from '@infra/kafka/kafka.module';
import { CommonModule } from '@modules/common/common.module';
import { RidesModule } from '@modules/rides/rides.module';
import { ReservationsModule } from '@modules/reservations/reservations.module';
import { HealthModule } from '@modules/health/health.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: '.env',
    }),
    DatabaseModule,
    CacheModule,
    KafkaModule,
    CommonModule,
    RidesModule,
    ReservationsModule,
    HealthModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // Middlewares configured in CommonModule
  }
}
