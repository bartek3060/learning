import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { REDIS_CONNECTION, TICKETS_DLQ, TICKETS_QUEUE } from './config';
import { MailModule } from './mail/mail.module';
import { TicketsProcessor } from './tickets/tickets.processor';

@Module({
  imports: [
    BullModule.forRoot({ connection: REDIS_CONNECTION }),
    BullModule.registerQueue({ name: TICKETS_QUEUE }, { name: TICKETS_DLQ }),
    MailModule,
  ],
  providers: [TicketsProcessor],
})
export class WorkerModule {}
