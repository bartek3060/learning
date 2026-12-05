import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Event } from '../events/event.entity';
import { DataSource, In, Repository } from 'typeorm';
import { Seat, SeatStatus } from './seat.entity';
import {
  isAvailableFor,
  isReservationExpired,
  RESERVATION_TTL_SECONDS,
} from './seat-reservation';

@Injectable()
export class SeatsService {
  constructor(
    @InjectRepository(Seat)
    private readonly seatRepository: Repository<Seat>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  public async getSeats(eventId: string) {
    const seats = await this.seatRepository.find({
      where: { eventId },
      order: { row: 'ASC', number: 'ASC' },
      select: {
        id: true,
        row: true,
        number: true,
        status: true,
        reservedUntil: true,
      },
    });

    if (
      seats.length === 0 &&
      !(await this.eventRepository.existsBy({ id: eventId }))
    ) {
      throw new NotFoundException(`Event with id ${eventId} not found`);
    }

    const now = new Date();

    return seats.map((seat) => ({
      id: seat.id,
      row: seat.row,
      number: seat.number,
      status: isReservationExpired(seat, now)
        ? SeatStatus.Available
        : seat.status,
    }));
  }

  public async reserveSeats(
    eventId: string,
    seatIds: string[],
    clientId: string,
  ) {
    return await this.dataSource.transaction(async (manager) => {
      const seats = await manager.find(Seat, {
        where: { eventId, id: In(seatIds) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });

      if (seats.length !== seatIds.length) {
        throw new NotFoundException('Some seats do not exist for this event');
      }

      const now = new Date();

      const unavailableSeatIds = seats
        .filter((seat) => !isAvailableFor(seat, clientId, now))
        .map((seat) => seat.id);

      if (unavailableSeatIds.length > 0) {
        throw new ConflictException({
          message: 'Seats are not available',
          unavailableSeatIds,
        });
      }

      await manager.update(
        Seat,
        { id: In(seatIds) },
        {
          status: SeatStatus.Reserved,
          reservedBy: clientId,
          reservedUntil: () =>
            `now() + make_interval(secs => ${RESERVATION_TTL_SECONDS})`,
        },
      );

      return { seatIds, expiresInSeconds: RESERVATION_TTL_SECONDS };
    });
  }

  public async releaseSeats(eventId: string, clientId: string): Promise<void> {
    await this.seatRepository.update(
      { eventId, reservedBy: clientId, status: SeatStatus.Reserved },
      { status: SeatStatus.Available, reservedBy: null, reservedUntil: null },
    );
  }
}
