import { Module } from '@nestjs/common';
import { CacheStore } from './cache-store';
import { SwrCache } from './swr-cache';

@Module({
  providers: [CacheStore, SwrCache],
  exports: [SwrCache],
})
export class CacheModule {}
