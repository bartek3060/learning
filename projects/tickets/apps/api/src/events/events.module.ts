import { Module } from '@nestjs/common';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from './event.entity';
import { CacheModule } from '../cache/cache.module';

@Module({
  controllers: [EventsController],
  imports: [TypeOrmModule.forFeature([Event]), CacheModule],
  providers: [EventsService],
})
export class EventsModule {}
