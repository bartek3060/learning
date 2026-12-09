import { Module } from '@nestjs/common';
import { LabStoreModule } from '../lab-store/lab-store.module';
import { FakeMailService } from './fake-mail.service';

@Module({
  imports: [LabStoreModule],
  providers: [FakeMailService],
  exports: [FakeMailService],
})
export class MailModule {}
