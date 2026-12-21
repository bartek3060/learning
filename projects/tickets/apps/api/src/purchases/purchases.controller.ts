import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Headers,
} from '@nestjs/common';
import { CreatePurchaseDto } from './create-purchase.dto';
import { PurchasesService } from './purchases.service';
import { Idempotent } from '@nestjs/idempotency';
import { ClientId } from '../seats/client-id.decorator';
@Controller('events/:eventId/purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Post()
  @Idempotent({ required: true })
  create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @ClientId(ParseUUIDPipe) clientId: string,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.purchasesService.create(
      eventId,
      idempotencyKey,
      clientId,
      dto.seatIds,
      dto.email,
    );
  }
}
