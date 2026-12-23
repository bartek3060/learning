import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { TICKETS_DLQ, TICKETS_QUEUE } from './ticket-mail.constants';
import { Seat } from '../seats/seat.entity';
import { Purchase } from '../purchases/purchase.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TicketMailProcessor } from './ticket-mail.processor';

@Module({
  imports: [
    BullModule.registerQueue({ name: TICKETS_QUEUE }, { name: TICKETS_DLQ }),
    MailModule,
    TypeOrmModule.forFeature([Purchase, Seat]),
  ],
  exports: [BullModule],
  providers: [TicketMailProcessor],
})
export class TicketMailModule {}
