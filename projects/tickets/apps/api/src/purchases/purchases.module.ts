import { Module } from '@nestjs/common';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';
import { Purchase } from './purchase.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from '../events/event.entity';
import { FakePaymentGateway } from './fake-payment-gateway';
import { Seat } from '../seats/seat.entity';
import { OutboxMessage } from '../outbox/outbox-message.entity';

@Module({
  controllers: [PurchasesController],
  providers: [PurchasesService, FakePaymentGateway],
  imports: [TypeOrmModule.forFeature([Purchase, Event, Seat, OutboxMessage])],
})
export class PurchasesModule {}
