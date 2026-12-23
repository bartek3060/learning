import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { DataSource, In, IsNull } from 'typeorm';
import { TICKETS_QUEUE } from '../ticket-mail/ticket-mail.constants';
import { OutboxMessage } from './outbox-message.entity';

export const RELAY_BATCH_SIZE = 50;

const DAY_IN_SECONDS = 24 * 60 * 60;

export const TICKET_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 1_000, jitter: 0.5 },
  removeOnComplete: { age: DAY_IN_SECONDS },
  removeOnFail: { age: 7 * DAY_IN_SECONDS },
};

@Injectable()
export class OutboxRelay {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectQueue(TICKETS_QUEUE) private readonly ticketsQueue: Queue,
  ) {}

  async relayBatch(): Promise<number> {
    return await this.dataSource.transaction(async (manager) => {
      const messages = await manager.find(OutboxMessage, {
        where: { processedAt: IsNull() },
        order: { createdAt: 'ASC' },
        take: RELAY_BATCH_SIZE,
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
      });

      if (!messages.length) {
        return 0;
      }

      for (const message of messages) {
        await this.ticketsQueue.add(message.type, message.payload, {
          ...TICKET_JOB_OPTIONS,
          jobId: message.id,
        });
      }

      await manager.update(
        OutboxMessage,
        { id: In(messages.map((message) => message.id)) },
        { processedAt: () => 'now()' },
      );

      return messages.length;
    });
  }
}
