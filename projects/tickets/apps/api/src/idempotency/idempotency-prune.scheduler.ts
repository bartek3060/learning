import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { IDEMPOTENCY_PRUNE_QUEUE } from './idempotency-prune.constants';

const PRUNE_INTERVAL_MS = 60 * 60 * 1_000;
const KEPT_JOBS = 24;

@Injectable()
export class IdempotencyPruneScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(IdempotencyPruneScheduler.name);

  constructor(
    @InjectQueue(IDEMPOTENCY_PRUNE_QUEUE) private readonly queue: Queue,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule().catch((error: unknown) =>
      this.logger.error('Could not schedule pruning', error),
    );
  }

  private async schedule(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'prune-expired-keys',
      { every: PRUNE_INTERVAL_MS },
      {
        name: 'prune-expired-keys',
        opts: { removeOnComplete: KEPT_JOBS, removeOnFail: KEPT_JOBS },
      },
    );
  }
}
