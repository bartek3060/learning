import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ClientId } from './client-id.decorator';
import { ReserveSeatsDto } from './reserve-seats.dto';
import { SeatsService } from './seats.service';

@Controller('events/:eventId/reservations')
export class ReservationsController {
  constructor(private readonly seatsService: SeatsService) {}

  @Post()
  public async reserveSeats(
    @ClientId(ParseUUIDPipe) clientId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() body: ReserveSeatsDto,
  ) {
    return await this.seatsService.reserveSeats(
      eventId,
      body.seatIds,
      clientId,
    );
  }

  @Delete()
  @HttpCode(204)
  public async releaseReservation(
    @ClientId(ParseUUIDPipe) clientId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ): Promise<void> {
    await this.seatsService.releaseSeats(eventId, clientId);
  }
}
