import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { CacheUnavailableError } from './cache-unavailable.error';

const COMMAND_TIMEOUT_MS = 500;

const UNLOCK_IF_OWNER = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`;

@Injectable()
export class CacheStore implements OnApplicationShutdown {
  private readonly logger = new Logger(CacheStore.name);
  private readonly redis: Redis;

  constructor(config: ConfigService) {
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      keyPrefix: 'cache:',
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      commandTimeout: COMMAND_TIMEOUT_MS,
    });
    this.redis.on('ready', () => this.logger.log('Cache connected'));
    this.redis.on('error', (error) =>
      this.logger.warn(`Cache unavailable: ${error.message}`),
    );
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.run(this.redis.get(key));
    return value === null ? null : (JSON.parse(value) as T);
  }

  async set(key: string, value: unknown, ttlMs: number): Promise<void> {
    await this.run(this.redis.set(key, JSON.stringify(value), 'PX', ttlMs));
  }

  async delete(key: string): Promise<void> {
    await this.run(this.redis.del(key));
  }

  async tryLock(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    const result = await this.run(
      this.redis.set(`lock:${key}`, token, 'PX', ttlMs, 'NX'),
    );
    return result === 'OK' ? token : null;
  }

  async unlock(key: string, token: string): Promise<void> {
    await this.run(this.redis.eval(UNLOCK_IF_OWNER, 1, `lock:${key}`, token));
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }

  private async run<T>(command: Promise<T>): Promise<T> {
    try {
      return await command;
    } catch (error) {
      throw new CacheUnavailableError(error);
    }
  }
}
