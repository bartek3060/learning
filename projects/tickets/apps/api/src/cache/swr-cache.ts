import { Injectable, Logger } from '@nestjs/common';
import { CacheStore } from './cache-store';
import { setTimeout as sleep } from 'node:timers/promises';
import { CacheUnavailableError } from './cache-unavailable.error';

const LOCK_TTL_MS = 5_000;
const LOCK_POLL_MS = 50;

export interface SwrOptions {
  freshMs: number;
  staleMs: number;
}

interface CacheEntry<T> {
  value: T;
  freshUntil: number;
}

@Injectable()
export class SwrCache {
  private readonly logger = new Logger(SwrCache.name);

  constructor(private readonly store: CacheStore) {}

  async getOrLoad<T>(
    key: string,
    load: () => Promise<T>,
    options: SwrOptions,
  ): Promise<T> {
    try {
      return await this.readOrRefresh(key, load, options);
    } catch (error) {
      if (error instanceof CacheUnavailableError) return await load();
      throw error;
    }
  }

  async invalidate(key: string): Promise<void> {
    try {
      await this.store.delete(key);
    } catch (error) {
      if (!(error instanceof CacheUnavailableError)) throw error;
      this.logger.warn(`Could not invalidate ${key}`);
    }
  }

  private async readOrRefresh<T>(
    key: string,
    load: () => Promise<T>,
    options: SwrOptions,
  ): Promise<T> {
    while (true) {
      const entry = await this.store.get<CacheEntry<T>>(key);
      if (!entry) {
        if (!(await this.refresh(key, load, options))) {
          await sleep(LOCK_POLL_MS);
        }
        continue;
      }

      if (entry.freshUntil < Date.now()) {
        this.refresh(key, load, options).catch((error: unknown) =>
          this.logger.error(`Could not refresh ${key}`, error),
        );
      }
      return entry.value;
    }
  }

  private async refresh<T>(
    key: string,
    load: () => Promise<T>,
    options: SwrOptions,
  ): Promise<boolean> {
    const token = await this.store.tryLock(key, LOCK_TTL_MS);

    if (!token) {
      return false;
    }
    try {
      const entry = await this.store.get<CacheEntry<T>>(key);
      if (entry && entry.freshUntil > Date.now()) {
        return true;
      }
      const value = await load();

      const freshEntry: CacheEntry<T> = {
        value,
        freshUntil: Date.now() + options.freshMs,
      };
      await this.store.set(key, freshEntry, options.staleMs);
      return true;
    } finally {
      await this.store.unlock(key, token);
    }
  }
}
