import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import { Queue } from "bullmq";
import {
  INVALID_EMAIL_EVERY,
  PURCHASES,
  TICKETS_DLQ,
  TICKETS_QUEUE,
} from "../config";
import { LabStore } from "../lab-store/lab-store.service";
import { TicketJob } from "../tickets/ticket-job";

@Injectable()
export class LabService {
  constructor(
    @InjectQueue(TICKETS_QUEUE) private readonly ticketsQueue: Queue<TicketJob>,
    @InjectQueue(TICKETS_DLQ) private readonly dlq: Queue<TicketJob>,
    private readonly labStore: LabStore,
  ) {}

  async produce() {
    for (let i = 1; i <= PURCHASES; i++) {
      const purchaseId = `p-${String(i).padStart(3, "0")}`;
      const hasValidEmail = i % INVALID_EMAIL_EVERY !== 0;
      const email = hasValidEmail
        ? `${purchaseId}@example.com`
        : `${purchaseId}@invalid.test`;

      await this.labStore.addPurchase(purchaseId, hasValidEmail);
      await this.ticketsQueue.add(
        "send-ticket",
        { purchaseId, email },
        {
          attempts: 5,
          backoff: { type: "exponential", delay: 500, jitter: 0.5 },
        },
      );
    }
    return { added: PURCHASES };
  }

  async report() {
    const queue = await this.ticketsQueue.getJobCounts(
      "waiting",
      "active",
      "delayed",
      "completed",
      "failed",
    );
    const dlq = await this.dlq.getJobCounts("waiting", "completed", "failed");
    const validPurchases = await this.labStore.getValidPurchases();
    const invalidPurchases = await this.labStore.getInvalidPurchases();
    const sentMails = await this.labStore.getSentMails();

    const mailsPerPurchase = new Map<string, number>();
    for (const purchaseId of sentMails) {
      mailsPerPurchase.set(
        purchaseId,
        (mailsPerPurchase.get(purchaseId) ?? 0) + 1,
      );
    }

    const missing = validPurchases
      .filter((id) => !mailsPerPurchase.has(id))
      .sort();
    const duplicated = [...mailsPerPurchase.entries()]
      .filter(([, count]) => count > 1)
      .map(([id, count]) => `${id} ×${count}`)
      .sort();

    return {
      finished: queue.waiting + queue.active + queue.delayed === 0,
      queue,
      dlqJobs: dlq.waiting + dlq.completed + dlq.failed,
      workerCrashes: await this.labStore.getCrashes(),
      purchases: {
        withValidEmail: validPurchases.length,
        withInvalidEmail: invalidPurchases.length,
      },
      tickets: {
        delivered: validPurchases.length - missing.length,
        mailsSentInTotal: sentMails.length,
        missing: missing.length,
        duplicated: duplicated.length,
        missingIds: missing,
        duplicatedIds: duplicated,
      },
    };
  }

  async reset() {
    await this.ticketsQueue.obliterate({ force: true });
    await this.dlq.obliterate({ force: true });
    await this.labStore.clear();
    return { reset: true };
  }
}
