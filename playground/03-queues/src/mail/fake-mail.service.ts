import { Injectable, Logger } from '@nestjs/common';
import { LabStore } from '../lab-store/lab-store.service';
import { MailRejectedError, MailServerUnavailableError } from './mail-errors';

const SERVER_DOWN_PROBABILITY = 0.2;
const CRASH_AFTER_SEND_PROBABILITY = 0.05;

@Injectable()
export class FakeMailService {
  private readonly logger = new Logger(FakeMailService.name);

  constructor(private readonly labStore: LabStore) {}

  async sendTicket(purchaseId: string, email: string): Promise<void> {
    await this.simulateNetworkDelay();

    if (email.endsWith('@invalid.test')) {
      throw new MailRejectedError(`Mailbox ${email} does not exist`);
    }

    if (Math.random() < SERVER_DOWN_PROBABILITY) {
      throw new MailServerUnavailableError('Mail server unavailable');
    }

    await this.labStore.recordSentMail(purchaseId);

    if (Math.random() < CRASH_AFTER_SEND_PROBABILITY) {
      await this.crashWorker(purchaseId);
    }
  }

  private simulateNetworkDelay(): Promise<void> {
    const ms = 50 + Math.random() * 250;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async crashWorker(purchaseId: string): Promise<never> {
    await this.labStore.recordCrash();
    this.logger.error(`Worker ${process.pid} crashed right after sending ${purchaseId}`);
    process.exit(1);
  }
}
