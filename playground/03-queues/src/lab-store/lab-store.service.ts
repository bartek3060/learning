import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CONNECTION } from '../config';

const KEYS = {
  validPurchases: 'lab:valid-purchases',
  invalidPurchases: 'lab:invalid-purchases',
  sentMails: 'lab:sent-mails',
  crashes: 'lab:crashes',
};

@Injectable()
export class LabStore implements OnModuleDestroy {
  private readonly redis = new Redis(REDIS_CONNECTION);

  async addPurchase(purchaseId: string, hasValidEmail: boolean): Promise<void> {
    const key = hasValidEmail ? KEYS.validPurchases : KEYS.invalidPurchases;
    await this.redis.sadd(key, purchaseId);
  }

  async recordSentMail(purchaseId: string): Promise<void> {
    await this.redis.rpush(KEYS.sentMails, purchaseId);
  }

  async recordCrash(): Promise<void> {
    await this.redis.incr(KEYS.crashes);
  }

  getValidPurchases(): Promise<string[]> {
    return this.redis.smembers(KEYS.validPurchases);
  }

  getInvalidPurchases(): Promise<string[]> {
    return this.redis.smembers(KEYS.invalidPurchases);
  }

  getSentMails(): Promise<string[]> {
    return this.redis.lrange(KEYS.sentMails, 0, -1);
  }

  async getCrashes(): Promise<number> {
    return Number((await this.redis.get(KEYS.crashes)) ?? 0);
  }

  async clear(): Promise<void> {
    const sentFlags = await this.redis.keys('ticket-sent:*');
    await this.redis.del(...Object.values(KEYS), ...sentFlags);
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
