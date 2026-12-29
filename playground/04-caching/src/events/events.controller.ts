import { Controller, Get } from '@nestjs/common';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get('no-cache')
  noCache() {
    return this.eventsService.noCache();
  }

  @Get('cache-aside')
  cacheAside() {
    return this.eventsService.cacheAside();
  }

  @Get('with-lock')
  withLock() {
    return this.eventsService.withLock();
  }

  @Get('stale-while-revalidate')
  staleWhileRevalidate() {
    return this.eventsService.staleWhileRevalidate();
  }
}
