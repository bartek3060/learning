import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { IDEMPOTENCY_PRUNE_QUEUE } from './idempotency-prune.constants';
import { IdempotencyPruneProcessor } from './idempotency-prune.processor';
import { IdempotencyPruneScheduler } from './idempotency-prune.scheduler';
import { TypeOrmIdempotencyStore } from './typeorm-idempotency.store';

@Module({
  imports: [BullModule.registerQueue({ name: IDEMPOTENCY_PRUNE_QUEUE })],
  providers: [
    TypeOrmIdempotencyStore,
    IdempotencyPruneProcessor,
    IdempotencyPruneScheduler,
  ],
})
export class IdempotencyStoreModule {}
