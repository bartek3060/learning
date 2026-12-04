import { Module } from '@nestjs/common';
import { Seat } from './seat.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeatsController } from './seats.controller';
import { SeatsService } from './seats.service';
import { Event } from '../events/event.entity';
import { ReservationsController } from './reservations.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Seat, Event])],
  controllers: [SeatsController, ReservationsController],
  providers: [SeatsService],
})
export class SeatsModule {}
