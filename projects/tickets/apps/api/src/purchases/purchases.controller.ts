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
@Controller('events/:eventId/purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Post()
  @Idempotent({ required: true })
  create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() dto: CreatePurchaseDto,
  ) {
    return this.purchasesService.create(eventId, idempotencyKey, dto.quantity);
  }
}
