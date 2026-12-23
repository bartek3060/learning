import {
  InjectQueue,
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { TICKETS_DLQ, TICKETS_QUEUE } from './ticket-mail.constants';
import { FakeMailService } from '../mail/fake-mail.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Purchase } from '../purchases/purchase.entity';
import { Seat } from '../seats/seat.entity';
import { Repository } from 'typeorm';
import { Job, Queue, UnrecoverableError } from 'bullmq';
import { MailRejectedError } from '../mail/mail-errors';

@Processor(TICKETS_QUEUE, { concurrency: 5 })
export class TicketMailProcessor extends WorkerHost {
  constructor(
    private readonly mail: FakeMailService,
    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,
    @InjectRepository(Seat) private readonly seatRepository: Repository<Seat>,
    @InjectQueue(TICKETS_DLQ) private readonly dlq: Queue,
  ) {
    super();
  }

  async process(job: { name: string; data: { purchaseId: string } }) {
    const { purchaseId } = job.data;

    const purchase = await this.purchaseRepository.findOne({
      where: { id: purchaseId },
      relations: { event: true },
    });

    if (!purchase) {
      throw new UnrecoverableError(`Purchase with ID ${purchaseId} not found`);
    }

    const { ticketSentAt, email, id, event } = purchase;

    if (ticketSentAt) {
      return;
    }

    const seats = await this.seatRepository.find({
      where: { purchaseId: id },
      select: { id: true, row: true, number: true },
      order: { row: 'ASC', number: 'ASC' },
    });

    try {
      await this.mail.sendTicket({
        purchaseId: id,
        email,
        eventName: event.name,
        seats: seats.map((seat) => ({
          row: seat.row,
          number: seat.number,
        })),
      });
    } catch (error) {
      if (error instanceof MailRejectedError) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
    await this.purchaseRepository.update(
      { id },
      { ticketSentAt: () => 'now()' },
    );
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<{ purchaseId: string }> | undefined, error: Error) {
    if (!job) return;

    const isFinal =
      error instanceof UnrecoverableError ||
      job.attemptsMade >= (job.opts.attempts ?? 1);
    if (!isFinal) return;

    await this.dlq.add(
      'dead-ticket',
      { ...job.data, reason: error.message, attemptsMade: job.attemptsMade },
      {
        jobId: job.data.purchaseId,
      },
    );
  }
}
