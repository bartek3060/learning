import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from './event.entity';
import { SwrCache } from '../cache/swr-cache';
import { UpdateEventDto } from './update-event.dto';

const EVENTS_CACHE_KEY = 'events';
const EVENTS_CACHE_OPTIONS = { freshMs: 30_000, staleMs: 600_000 };

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventsRepository: Repository<Event>,
    private readonly cache: SwrCache,
  ) {}

  public async getEvents(): Promise<Event[]> {
    return await this.cache.getOrLoad(
      EVENTS_CACHE_KEY,
      () =>
        this.eventsRepository.find({
          order: { startsAt: 'ASC' },
        }),
      EVENTS_CACHE_OPTIONS,
    );
  }

  public async updateEvent(id: string, dto: UpdateEventDto): Promise<void> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Nothing to update');
    }
    const result = await this.eventsRepository.update({ id }, dto);

    if (result.affected === 0) {
      throw new NotFoundException(`Event with id ${id} not found`);
    }

    await this.cache.invalidate(EVENTS_CACHE_KEY);
  }
}
