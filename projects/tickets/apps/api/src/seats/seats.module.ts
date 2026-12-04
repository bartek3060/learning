import { Module } from '@nestjs/common';
import { Seat } from './seat.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeatsController } from './seats.controller';
import { SeatsService } from './seats.service';
import { Event } from '../events/event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Seat, Event])],
  controllers: [SeatsController],
  providers: [SeatsService],
})
export class SeatsModule {}
