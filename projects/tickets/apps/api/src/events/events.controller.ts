import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { UpdateEventDto } from './update-event.dto';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  async getEvents() {
    return await this.eventsService.getEvents();
  }

  @Patch(':eventId')
  @HttpCode(204)
  async updateEvent(
    @Param('eventId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventDto,
  ) {
    await this.eventsService.updateEvent(id, dto);
  }
}
