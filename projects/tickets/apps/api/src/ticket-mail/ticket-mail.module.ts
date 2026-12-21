import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { TICKETS_DLQ, TICKETS_QUEUE } from './ticket-mail.constants';

@Module({
  imports: [
    BullModule.registerQueue({ name: TICKETS_QUEUE }, { name: TICKETS_DLQ }),
    MailModule,
  ],
  exports: [BullModule],
})
export class TicketMailModule {}
