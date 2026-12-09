import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TICKETS_QUEUE } from '../config';
import { FakeMailService } from '../mail/fake-mail.service';
import { TicketJob } from './ticket-job';

@Processor(TICKETS_QUEUE, {
  concurrency: 2,
  lockDuration: 5_000,
  stalledInterval: 5_000,
  maxStalledCount: 5,
})
export class TicketsProcessor extends WorkerHost {
  private readonly logger = new Logger(TicketsProcessor.name);

  constructor(private readonly mail: FakeMailService) {
    super();
  }

  async process(job: Job<TicketJob>): Promise<void> {
    await this.mail.sendTicket(job.data.purchaseId, job.data.email);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<TicketJob>, error: Error): void {
    this.logger.warn(`${job.data.purchaseId} failed: ${error.message}`);
  }
}
