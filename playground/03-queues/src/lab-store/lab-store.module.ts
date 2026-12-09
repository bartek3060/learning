import { Module } from '@nestjs/common';
import { LabStore } from './lab-store.service';

@Module({
  providers: [LabStore],
  exports: [LabStore],
})
export class LabStoreModule {}
