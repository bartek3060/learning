import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { REDIS_CONNECTION, TICKETS_DLQ, TICKETS_QUEUE } from './config';
import { LabController } from './lab/lab.controller';
import { LabService } from './lab/lab.service';
import { LabStoreModule } from './lab-store/lab-store.module';

@Module({
  imports: [
    BullModule.forRoot({ connection: REDIS_CONNECTION }),
    BullModule.registerQueue({ name: TICKETS_QUEUE }, { name: TICKETS_DLQ }),
    LabStoreModule,
  ],
  controllers: [LabController],
  providers: [LabService],
})
export class AppModule {}
