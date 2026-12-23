import 'dotenv/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DataSource } from 'typeorm';

const API_URL = 'http://localhost:3000/api';
const MAILBOX_FILE = join(process.cwd(), '.mailbox', 'sent.jsonl');
const MAX_PAYMENT_ATTEMPTS = 30;
const WAIT_TIMEOUT_MS = 60_000;
const POLL_MS = 250;

type SentMail = {
  purchaseId: string;
  email: string;
  seats: { row: string; number: number }[];
};

let failures = 0;

function check(name: string, ok: boolean, details: unknown): void {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${name}`);
  if (!ok) console.log('   ', JSON.stringify(details));
}

async function waitFor(condition: () => Promise<boolean>): Promise<boolean> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
}

async function mailsFor(purchaseId: string): Promise<SentMail[]> {
  const content = await readFile(MAILBOX_FILE, 'utf8').catch(() => '');
  return content
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as SentMail)
    .filter((mail) => mail.purchaseId === purchaseId);
}

async function main(): Promise<void> {
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await db.initialize();
  const connection = new Redis(process.env.REDIS_URL ?? '', { maxRetriesPerRequest: null });
  const tickets = new Queue('tickets', { connection });
  const dlq = new Queue('tickets-dlq', { connection });

  const [event] = await db.query<{ id: string; name: string }[]>(
    'SELECT id, name FROM events ORDER BY "startsAt" LIMIT 1',
  );
  if (!event) throw new Error('No events in the database - run npm run seed');

  const seatIds = (
    await db.query<{ id: string }[]>(
      `SELECT id FROM seats WHERE "eventId" = $1 ORDER BY "row", "number" OFFSET 30 LIMIT 2`,
      [event.id],
    )
  ).map((row) => row.id);
  if (seatIds.length < 2) throw new Error('Test event needs at least 32 seats - run npm run seed');

  const resetSeats = () =>
    db.query(
      `UPDATE seats SET status = 'available', "reservedBy" = NULL, "reservedUntil" = NULL, "purchaseId" = NULL
       WHERE id = ANY($1::uuid[])`,
      [seatIds],
    );

  const ticketSentAt = async (purchaseId: string): Promise<Date | null> => {
    const [row] = await db.query<{ ticketSentAt: Date | null }[]>(
      'SELECT "ticketSentAt" FROM purchases WHERE id = $1',
      [purchaseId],
    );
    return row?.ticketSentAt ?? null;
  };

  async function buy(email: string): Promise<string> {
    await resetSeats();
    const clientId = crypto.randomUUID();
    const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      fetch(`${API_URL}/events/${event!.id}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId, ...headers },
        body: JSON.stringify(body),
      });

    await post('reservations', { seatIds });
    for (let attempt = 0; attempt < MAX_PAYMENT_ATTEMPTS; attempt++) {
      const res = await post('purchases', { seatIds, email }, { 'Idempotency-Key': crypto.randomUUID() });
      if (res.status === 201) return ((await res.json()) as { purchaseId: string }).purchaseId;
      if (res.status !== 402) throw new Error(`Purchase failed: ${res.status} ${await res.text()}`);
    }
    throw new Error(`${MAX_PAYMENT_ATTEMPTS} declined payments in a row - check FakePaymentGateway`);
  }

  console.log(`Test event: ${event.name} (${event.id}), using seats 31-32\n`);

  try {
    {
      const purchaseId = await buy('buyer@example.com');
      const sent = await waitFor(async () => (await ticketSentAt(purchaseId)) !== null);
      const mails = await mailsFor(purchaseId);
      check('Purchase → ticketSentAt is set', sent, { purchaseId });
      check(
        'Purchase → exactly one mail with both seats',
        mails.length === 1 && mails[0]?.email === 'buyer@example.com' && mails[0].seats.length === 2,
        mails,
      );

      const [message] = await db.query<{ id: string }[]>(
        `INSERT INTO outbox_messages (type, payload)
         VALUES ('send-ticket', jsonb_build_object('purchaseId', $1::text)) RETURNING id`,
        [purchaseId],
      );
      const completed = await waitFor(
        async () => (await (await tickets.getJob(message!.id))?.isCompleted()) ?? false,
      );
      const mailsAfterRepeat = await mailsFor(purchaseId);
      check(
        'Second message for the same purchase → job completes without a second mail',
        completed && mailsAfterRepeat.length === 1,
        { completed, mails: mailsAfterRepeat.length },
      );
    }

    {
      const purchaseId = await buy('nobody@invalid.test');
      await waitFor(async () => (await dlq.getJob(purchaseId)) !== undefined);
      const dead = await dlq.getJob(purchaseId);
      const data = dead?.data as { reason?: string; attemptsMade?: number } | undefined;
      check(
        'Rejected address → dead letter queue after a single attempt, with a reason',
        data?.attemptsMade === 1 && (data.reason ?? '').includes('does not exist'),
        data ?? 'not in DLQ',
      );
      check(
        'Rejected address → no mail, ticketSentAt stays empty',
        (await mailsFor(purchaseId)).length === 0 && (await ticketSentAt(purchaseId)) === null,
        await mailsFor(purchaseId),
      );
      await dead?.remove();
    }
  } finally {
    await resetSeats();
    await tickets.close();
    await dlq.close();
    await connection.quit();
    await db.destroy();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\nFailed: ${failures}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
