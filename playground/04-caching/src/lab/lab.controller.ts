import { Controller, Get, Post } from '@nestjs/common';
import { CacheService } from '../cache/cache.service';
import { EventsRepository } from '../database/events.repository';

@Controller('lab')
export class LabController {
  constructor(
    private readonly repository: EventsRepository,
    private readonly cache: CacheService,
  ) {}

  @Get('queries')
  queries() {
    return { queries: this.repository.getQueryCount() };
  }

  @Post('reset')
  async reset() {
    await this.cache.clear();
    this.repository.resetQueryCount();
    return { reset: true };
  }
}
