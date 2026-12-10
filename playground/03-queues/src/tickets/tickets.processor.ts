import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { Job, Queue, UnrecoverableError } from "bullmq";
import { REDIS_CONNECTION, TICKETS_DLQ, TICKETS_QUEUE } from "../config";
import { FakeMailService } from "../mail/fake-mail.service";
import { TicketJob } from "./ticket-job";
import { MailRejectedError } from "../mail/mail-errors";
import { Redis } from "ioredis";

@Processor(TICKETS_QUEUE, {
  concurrency: 2,
  lockDuration: 5_000,
  stalledInterval: 5_000,
  maxStalledCount: 5,
})
export class TicketsProcessor extends WorkerHost {
  private readonly logger = new Logger(TicketsProcessor.name);
  private readonly redis = new Redis(REDIS_CONNECTION);

  constructor(
    private readonly mail: FakeMailService,
    @InjectQueue(TICKETS_DLQ) private readonly dlq: Queue<TicketJob>,
  ) {
    super();
  }

  async process(job: Job<TicketJob>): Promise<void> {
    try {
      const sentKey = `ticket-sent:${job.data.purchaseId}`;
      if ((await this.redis.exists(sentKey)) === 1) {
        this.logger.warn(
          `${job.data.purchaseId} already sent, skipping job ${job.id}`,
        );
        return;
      }
      await this.mail.sendTicket(job.data.purchaseId, job.data.email);
      await this.redis.set(sentKey, "1");
    } catch (error) {
      if (error instanceof MailRejectedError) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }

  @OnWorkerEvent("failed")
  async onFailed(job: Job<TicketJob>, error: Error): Promise<void> {
    this.logger.warn(`${job.data.purchaseId} failed: ${error.message}`);

    const isFinal =
      error instanceof UnrecoverableError ||
      job.attemptsMade >= (job.opts.attempts ?? 1);
    if (isFinal) {
      await this.dlq.add("dead-ticket", job.data);
    }
  }
}
