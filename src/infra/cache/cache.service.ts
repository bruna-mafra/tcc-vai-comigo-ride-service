// src/infra/cache/cache.service.ts
import { Injectable, Logger, Inject, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';
import { CacheConfig } from '@config/configuration';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private client: RedisClientType;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    const cacheConfig = this.configService.get<CacheConfig>('cache');
    const redisUrl = cacheConfig.password
      ? `redis://:${cacheConfig.password}@${cacheConfig.host}:${cacheConfig.port}`
      : `redis://${cacheConfig.host}:${cacheConfig.port}`;

    this.client = createClient({ url: redisUrl });
    this.client.on('error', (err) => this.logger.error(`Redis error: ${err}`));
    this.client.on('connect', () => this.logger.log('Redis connected'));

    try {
      await this.client.connect();
      this.logger.log('Cache (Redis) connected successfully');
    } catch (error) {
      this.logger.error(`Failed to connect to Redis: ${error.message}`);
      throw error;
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.disconnect();
      this.logger.log('Redis disconnected');
    }
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      this.logger.warn(`Cache get error for key "${key}": ${error.message}`);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    try {
      const cacheConfig = this.configService.get<CacheConfig>('cache');
      const ttl = ttlSeconds || cacheConfig.ttl;
      await this.client.setEx(key, ttl, JSON.stringify(value));
    } catch (error) {
      this.logger.warn(`Cache set error for key "${key}": ${error.message}`);
    }
  }

  async del(key: string): Promise<number> {
    try {
      return await this.client.del(key);
    } catch (error) {
      this.logger.warn(`Cache delete error for key "${key}": ${error.message}`);
      return 0;
    }
  }

  async delByPattern(pattern: string): Promise<number> {
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) return 0;
      return await this.client.del(keys);
    } catch (error) {
      this.logger.warn(`Cache delete by pattern error for pattern "${pattern}": ${error.message}`);
      return 0;
    }
  }

  async clear(): Promise<void> {
    try {
      await this.client.flushDb();
      this.logger.log('Cache cleared');
    } catch (error) {
      this.logger.warn(`Cache clear error: ${error.message}`);
    }
  }

  isConnected(): boolean {
    return this.client?.isOpen || false;
  }
}
