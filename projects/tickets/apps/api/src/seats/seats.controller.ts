import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { SeatsService } from './seats.service';

@Controller('events/:eventId/seats')
export class SeatsController {
  constructor(private readonly seatsService: SeatsService) {}

  @Get()
  public async getSeats(@Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.seatsService.getSeats(eventId);
  }
}
