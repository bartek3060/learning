import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Event } from './event.entity';
import { UpdateEventDto } from './update-event.dto';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';

const EVENTS_CACHE_KEY = 'events';
const EVENTS_CACHE_OPTIONS = { ttl: 600_000, refreshThreshold: 570_000 };

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventsRepository: Repository<Event>,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  public async getEvents(): Promise<Event[]> {
    return await this.cache.wrap(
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

    await this.cache.del(EVENTS_CACHE_KEY);
  }
}
