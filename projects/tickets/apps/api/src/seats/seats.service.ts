import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Event } from '../events/event.entity';
import { Repository } from 'typeorm';
import { Seat } from './seat.entity';

@Injectable()
export class SeatsService {
  constructor(
    @InjectRepository(Seat)
    private readonly seatRepository: Repository<Seat>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
  ) {}

  public async getSeats(eventId: string) {
    const seats = await this.seatRepository.find({
      where: { eventId },
      order: { row: 'ASC', number: 'ASC' },
      select: { id: true, row: true, number: true, status: true },
    });

    if (
      seats.length === 0 &&
      !(await this.eventRepository.existsBy({ id: eventId }))
    ) {
      throw new NotFoundException(`Event with id ${eventId} not found`);
    }
    return seats;
  }
}
