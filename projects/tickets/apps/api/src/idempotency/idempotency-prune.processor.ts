import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { IDEMPOTENCY_PRUNE_QUEUE } from './idempotency-prune.constants';
import { TypeOrmIdempotencyStore } from './typeorm-idempotency.store';

const PRUNE_BATCH_SIZE = 1_000;

@Processor(IDEMPOTENCY_PRUNE_QUEUE)
export class IdempotencyPruneProcessor extends WorkerHost {
  private readonly logger = new Logger(IdempotencyPruneProcessor.name);

  constructor(private readonly store: TypeOrmIdempotencyStore) {
    super();
  }

  async process(): Promise<number> {
    let total = 0;
    let deleted: number;

    do {
      deleted = await this.store.prune(PRUNE_BATCH_SIZE);
      total += deleted;
    } while (deleted === PRUNE_BATCH_SIZE);

    this.logger.log(`Pruned ${total} expired idempotency key(s)`);
    return total;
  }
}
