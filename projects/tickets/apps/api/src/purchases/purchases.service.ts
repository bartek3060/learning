import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Purchase } from './purchase.entity';
import { Event } from '../events/event.entity';
import { DataSource, In, Repository } from 'typeorm';
import { FakePaymentGateway } from './fake-payment-gateway';
import { PaymentDeclinedError } from './payment-declined.error';
import { Seat, SeatStatus } from '../seats/seat.entity';
import { isHeldBy, PAYMENT_HOLD_SECONDS } from '../seats/seat-reservation';
import { OutboxMessage } from '../outbox/outbox-message.entity';

export interface PurchaseResult {
  purchaseId: string;
  quantity: number;
  amountCents: number;
  seatIds: string[];
}

@Injectable()
export class PurchasesService {
  constructor(
    private readonly fakePaymentGateway: FakePaymentGateway,
    @InjectRepository(Purchase)
    private readonly purchaseRepository: Repository<Purchase>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(Seat) private readonly seatRepository: Repository<Seat>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  public async create(
    eventId: string,
    idempotencyKey: string,
    clientId: string,
    seatIds: string[],
    email: string,
  ): Promise<PurchaseResult> {
    const existingPurchase = await this.purchaseRepository.findOne({
      where: { idempotencyKey },
    });

    if (existingPurchase) {
      const seats = await this.seatRepository.find({
        where: { purchaseId: existingPurchase.id },
        select: { id: true },
      });
      return {
        purchaseId: existingPurchase.id,
        quantity: existingPurchase.quantity,
        amountCents: existingPurchase.amountCents,
        seatIds: seats.map((seat) => seat.id),
      };
    }

    const event = await this.eventRepository.findOne({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException(`Event with id ${eventId} not found`);
    }

    const amountCents = seatIds.length * event.priceCents;

    await this.holdSeatsForPayment(eventId, seatIds, clientId);

    const paymentId = await this.charge(amountCents, idempotencyKey);

    return await this.completePurchase(
      eventId,
      seatIds,
      clientId,
      idempotencyKey,
      paymentId,
      amountCents,
      email,
    );
  }

  private async holdSeatsForPayment(
    eventId: string,
    seatIds: string[],
    clientId: string,
  ): Promise<void> {
    return await this.dataSource.transaction(async (manager) => {
      const seats = await manager.find(Seat, {
        where: { eventId, id: In(seatIds) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });

      if (seats.length < seatIds.length) {
        throw new NotFoundException('Some seats not found');
      }

      const now = new Date();
      const unavailableSeatIds = seats
        .filter((seat) => !isHeldBy(seat, clientId, now))
        .map((seat) => seat.id);

      if (unavailableSeatIds.length > 0) {
        throw new ConflictException({
          message: 'Reservation expired',
          unavailableSeatIds,
        });
      }

      await manager.update(
        Seat,
        { id: In(seatIds) },
        {
          reservedUntil: () =>
            `now() + make_interval(secs => ${PAYMENT_HOLD_SECONDS})`,
        },
      );
    });
  }

  private async charge(
    amountCents: number,
    idempotencyKey: string,
  ): Promise<string> {
    try {
      return await this.fakePaymentGateway.charge(amountCents, idempotencyKey);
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

  private async completePurchase(
    eventId: string,
    seatIds: string[],
    clientId: string,
    idempotencyKey: string,
    paymentId: string,
    amountCents: number,
    email: string,
  ): Promise<PurchaseResult> {
    const result = await this.dataSource.transaction(async (manager) => {
      const seats = await manager.find(Seat, {
        where: { eventId, id: In(seatIds) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });

      const now = new Date();

      const heldSeatIds = new Set(
        seats
          .filter((seat) => isHeldBy(seat, clientId, now))
          .map((seat) => seat.id),
      );
      const unavailableSeatIds = seatIds.filter((id) => !heldSeatIds.has(id));

      if (unavailableSeatIds.length > 0) {
        return { ok: false as const, unavailableSeatIds };
      }

      const purchase = await manager.save(Purchase, {
        event: { id: eventId },
        quantity: seatIds.length,
        amountCents,
        idempotencyKey,
        paymentId,
        email,
      });

      await manager.update(
        Seat,
        { id: In(seatIds) },
        {
          status: SeatStatus.Sold,
          purchaseId: purchase.id,
          reservedBy: null,
          reservedUntil: null,
        },
      );

      await manager.save(OutboxMessage, {
        type: 'send-ticket',
        payload: { purchaseId: purchase.id },
      });

      return { ok: true as const, purchase };
    });

    if (!result.ok) {
      await this.fakePaymentGateway.refund(paymentId);
      throw new ConflictException({
        message: 'Reservation expired during payment',
        unavailableSeatIds: result.unavailableSeatIds,
      });
    }

    return {
      purchaseId: result.purchase.id,
      quantity: result.purchase.quantity,
      amountCents,
      seatIds,
    };
  }
}
