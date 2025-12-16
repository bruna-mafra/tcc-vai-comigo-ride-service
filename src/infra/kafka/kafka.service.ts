// src/infra/kafka/kafka.service.ts
import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';
import { KafkaConfig } from '@config/configuration';

export enum RideDomainEvent {
  RIDE_CREATED = 'ride.created',
  RIDE_UPDATED = 'ride.updated',
  RIDE_CANCELLED = 'ride.cancelled',
  RIDE_RESERVED = 'ride.reserved',
  RESERVATION_CANCELLED = 'ride.reservation_cancelled',
  RESERVATION_RETRY = 'ride.reservation.retry',
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka;
  private producer: Producer;
  private consumer: Consumer;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    const kafkaConfig = this.configService.get<KafkaConfig>('kafka');

    this.kafka = new Kafka({
      clientId: kafkaConfig.clientId,
      brokers: kafkaConfig.brokers,
      logLevel: logLevel.ERROR,
      connectionTimeout: 10000,
      requestTimeout: 30000,
    });

    this.producer = this.kafka.producer({
      idempotent: true,
      transactionTimeout: 30000,
    });

    try {
      await this.producer.connect();
      this.logger.log('Kafka Producer connected');
    } catch (error) {
      this.logger.error(`Failed to connect Kafka Producer: ${error.message}`);
      throw error;
    }
  }

  async onModuleDestroy() {
    if (this.producer) {
      await this.producer.disconnect();
      this.logger.log('Kafka Producer disconnected');
    }
    if (this.consumer) {
      await this.consumer.disconnect();
      this.logger.log('Kafka Consumer disconnected');
    }
  }

  async publishEvent(topic: string, event: RideDomainEvent, data: Record<string, any>) {
    try {
      const message = {
        key: `${event}-${Date.now()}`,
        value: JSON.stringify({
          event,
          timestamp: new Date().toISOString(),
          data,
        }),
        headers: {
          'correlation-id': data.correlationId || 'unknown',
          'event-type': event,
        },
      };

      await this.producer.send({
        topic,
        messages: [message],
        timeout: 30000,
        compression: 1, // GZIP
      });

      this.logger.debug(`Event published: ${event} to topic ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to publish event ${event}: ${error.message}`);
      throw error;
    }
  }

  async subscribeToTopic(
    topic: string,
    handler: (data: Record<string, any>, topic: string, partition: number) => Promise<void>,
  ) {
    const kafkaConfig = this.configService.get<KafkaConfig>('kafka');

    this.consumer = this.kafka.consumer({ groupId: kafkaConfig.groupId });

    try {
      await this.consumer.connect();
      await this.consumer.subscribe({ topic, fromBeginning: false });

      await this.consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
          try {
            const data = JSON.parse(message.value.toString());
            this.logger.debug(`Message received from topic ${topic}: ${message.key}`);
            await handler(data, topic, partition);
          } catch (error) {
            this.logger.error(`Error processing message from topic ${topic}: ${error.message}`);
            // Requeue for retry
            await this.publishEvent(
              topic,
              RideDomainEvent.RESERVATION_RETRY,
              { originalMessage: message, error: error.message },
            );
          }
        },
      });

      this.logger.log(`Consumer subscribed to topic: ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to subscribe to topic ${topic}: ${error.message}`);
      throw error;
    }
  }
}
