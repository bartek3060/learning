import KeyvRedis from '@keyv/redis';
import { CacheModule as NestCacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const CONNECTION_TIMEOUT_MS = 500;

@Module({
  imports: [
    NestCacheModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        stores: [
          new KeyvRedis(
            {
              url: config.getOrThrow<string>('REDIS_URL'),
              disableOfflineQueue: true,
            },
            { connectionTimeout: CONNECTION_TIMEOUT_MS },
          ),
        ],
        namespace: 'cache',
      }),
    }),
  ],
  exports: [NestCacheModule],
})
export class CacheModule {}
