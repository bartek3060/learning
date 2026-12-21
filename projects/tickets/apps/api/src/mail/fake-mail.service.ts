import { Injectable, Logger } from '@nestjs/common';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { MailRejectedError, MailServerUnavailableError } from './mail-errors';

const SERVER_DOWN_PROBABILITY = 0.2;
const MAILBOX_DIR = join(process.cwd(), '.mailbox');
const MAILBOX_FILE = join(MAILBOX_DIR, 'sent.jsonl');

export interface TicketMail {
  purchaseId: string;
  email: string;
  eventName: string;
  seats: { row: string; number: number }[];
}

@Injectable()
export class FakeMailService {
  private readonly logger = new Logger(FakeMailService.name);

  async sendTicket(mail: TicketMail): Promise<void> {
    await this.simulateNetworkDelay();

    if (mail.email.endsWith('@invalid.test')) {
      throw new MailRejectedError(`Mailbox ${mail.email} does not exist`);
    }

    if (Math.random() < SERVER_DOWN_PROBABILITY) {
      throw new MailServerUnavailableError('Mail server unavailable');
    }

    await mkdir(MAILBOX_DIR, { recursive: true });
    await appendFile(
      MAILBOX_FILE,
      JSON.stringify({ ...mail, sentAt: new Date().toISOString() }) + '\n',
    );
    this.logger.log(`Ticket for purchase ${mail.purchaseId} sent to ${mail.email}`);
  }

  private simulateNetworkDelay(): Promise<void> {
    const ms = 50 + Math.random() * 250;
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
