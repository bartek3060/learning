import { Module } from '@nestjs/common';
import { CacheService } from './cache/cache.service';
import { EventsRepository } from './database/events.repository';
import { EventsController } from './events/events.controller';
import { EventsService } from './events/events.service';
import { LabController } from './lab/lab.controller';

@Module({
  controllers: [EventsController, LabController],
  providers: [EventsService, EventsRepository, CacheService],
})
export class AppModule {}
