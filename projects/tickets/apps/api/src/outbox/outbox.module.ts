import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TicketMailModule } from '../ticket-mail/ticket-mail.module';
import { OutboxMessage } from './outbox-message.entity';
import { OutboxRelay } from './outbox-relay.service';
import { OutboxRelayScheduler } from './outbox-relay.scheduler';

@Module({
  imports: [TypeOrmModule.forFeature([OutboxMessage]), TicketMailModule],
  providers: [OutboxRelay, OutboxRelayScheduler],
})
export class OutboxModule {}
