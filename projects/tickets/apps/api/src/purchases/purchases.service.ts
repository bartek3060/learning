import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Purchase } from './purchase.entity';
import { Event } from '../events/event.entity';
import { Repository } from 'typeorm';
import { FakePaymentGateway } from './fake-payment-gateway';
import { PaymentDeclinedError } from './payment-declined.error';

@Injectable()
export class PurchasesService {
  constructor(
    private readonly fakePaymentGateway: FakePaymentGateway,
    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  public async create(
    eventId: string,
    idempotencyKey: string,
    quantity: number,
  ) {
    const existing = await this.purchaseRepository.findOneBy({
      idempotencyKey,
    });
    if (existing) {
      return {
        purchaseId: existing.id,
        quantity: existing.quantity,
        amountCents: existing.amountCents,
      };
    }

    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    const purchase = this.purchaseRepository.create({
      event,
      quantity,
      amountCents: quantity * event.priceCents,
      idempotencyKey,
    });

    try {
      const paymentId = await this.fakePaymentGateway.charge(
        purchase.amountCents,
        idempotencyKey,
      );
      purchase.paymentId = paymentId;

      const saved = await this.purchaseRepository.save(purchase);
      return {
        purchaseId: saved.id,
        quantity: saved.quantity,
        amountCents: saved.amountCents,
      };
    } catch (error) {
      if (error instanceof PaymentDeclinedError) {
        throw new HttpException(
          'Payment declined',
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
      throw error;
    }
  }
}
