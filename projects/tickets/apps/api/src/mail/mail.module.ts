import { Module } from '@nestjs/common';
import { FakeMailService } from './fake-mail.service';

@Module({
  providers: [FakeMailService],
  exports: [FakeMailService],
})
export class MailModule {}
