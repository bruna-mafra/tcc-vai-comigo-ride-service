// src/config/configuration.ts
export interface AppConfig {
  port: number;
  nodeEnv: string;
  name: string;
  jwtSecret: string;
  jwtExpiration: number;
  logLevel: string;
  correlationIdHeader: string;
  prometheusEnabled: boolean;
  datadogEnabled: boolean;
  datadogApiKey: string;
}

export interface DatabaseConfig {
  url: string;
}

export interface CacheConfig {
  host: string;
  port: number;
  password: string;
  ttl: number;
  lruMaxItems: number;
}

export interface KafkaConfig {
  brokers: string[];
  groupId: string;
  clientId: string;
}

export interface RetryConfig {
  maxAttempts: number;
  backoffMs: number;
}

export const configuration = () => ({
  app: {
    port: parseInt(process.env.APP_PORT || '3000'),
    nodeEnv: process.env.NODE_ENV || 'development',
    name: process.env.APP_NAME || 'ride-service',
    jwtSecret: process.env.JWT_SECRET || 'secret',
    jwtExpiration: parseInt(process.env.JWT_EXPIRATION || '3600'),
    logLevel: process.env.LOG_LEVEL || 'info',
    correlationIdHeader: process.env.CORRELATION_ID_HEADER || 'x-correlation-id',
    prometheusEnabled: process.env.PROMETHEUS_ENABLED === 'true',
    datadogEnabled: process.env.DATADOG_ENABLED === 'true',
    datadogApiKey: process.env.DATADOG_API_KEY || '',
  } as AppConfig,
  database: {
    url: process.env.DATABASE_URL || 'postgresql://localhost/ride_db',
  } as DatabaseConfig,
  cache: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || '',
    ttl: parseInt(process.env.CACHE_TTL || '180'),
    lruMaxItems: parseInt(process.env.CACHE_LRU_MAX_ITEMS || '10000'),
  } as CacheConfig,
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    groupId: process.env.KAFKA_GROUP_ID || 'ride-service-group',
    clientId: process.env.KAFKA_CLIENT_ID || 'ride-service',
  } as KafkaConfig,
  retry: {
    maxAttempts: parseInt(process.env.RETRY_MAX_ATTEMPTS || '3'),
    backoffMs: parseInt(process.env.RETRY_BACKOFF_MS || '1000'),
  } as RetryConfig,
});
