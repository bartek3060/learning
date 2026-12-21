import 'dotenv/config';
import { DataSource } from 'typeorm';

const API_URL = 'http://localhost:3000/api';
const MISSING_EVENT_ID = '00000000-0000-4000-8000-000000000000';
const MAX_ATTEMPTS = 30;
const PAYMENT_STARTED_AFTER_MS = 400;
const BUYER_EMAIL = 'buyer@example.com';

type PurchaseBody = {
  purchaseId?: string;
  quantity?: number;
  amountCents?: number;
  seatIds?: string[];
  unavailableSeatIds?: string[];
  message?: string | string[];
};

type Result = { status: number; replayed: boolean; body: PurchaseBody };

type SeatRow = {
  id: string;
  status: string;
  reservedBy: string | null;
  purchaseId: string | null;
};

let failures = 0;

function check(name: string, ok: boolean, details: unknown): void {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${name}`);
  if (!ok) console.log('   ', JSON.stringify(details));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function reserve(eventId: string, seatIds: string[], clientId: string): Promise<number> {
  const res = await fetch(`${API_URL}/events/${eventId}/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
    body: JSON.stringify({ seatIds }),
  });
  return res.status;
}

async function purchase(
  eventId: string,
  body: Record<string, unknown>,
  headers: Record<string, string>,
): Promise<Result> {
  const res = await fetch(`${API_URL}/events/${eventId}/purchases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return {
    status: res.status,
    replayed: res.headers.get('idempotent-replayed') === 'true',
    body: (await res.json()) as PurchaseBody,
  };
}

const headersFor = (clientId: string, key: string) => ({
  'X-Client-Id': clientId,
  'Idempotency-Key': key,
});

function countStatuses(results: Result[]): Record<number, number> {
  return results.reduce<Record<number, number>>((acc, { status }) => {
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
}

async function main(): Promise<void> {
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await db.initialize();

  const resetSeats = (ids: string[]) =>
    db.query(
      `UPDATE seats SET status = 'available', "reservedBy" = NULL, "reservedUntil" = NULL, "purchaseId" = NULL
       WHERE id = ANY($1::uuid[])`,
      [ids],
    );

  const loadSeats = async (ids: string[]): Promise<Map<string, SeatRow>> => {
    const rows = await db.query<SeatRow[]>(
      `SELECT id, status, "reservedBy", "purchaseId" FROM seats WHERE id = ANY($1::uuid[])`,
      [ids],
    );
    return new Map(rows.map((row) => [row.id, row]));
  };

  const countPurchasesWithKey = async (key: string): Promise<number> => {
    const [row] = await db.query<{ count: string }[]>(
      `SELECT count(*) FROM purchases WHERE "idempotencyKey" = $1`,
      [key],
    );
    return Number(row?.count ?? 0);
  };

  const events = await db.query<{ id: string; name: string }[]>(
    'SELECT id, name FROM events ORDER BY "startsAt"',
  );
  const event = events[0];
  if (!event) throw new Error('No events in the database - run npm run seed');

  const allSeatIds = (
    await db.query<{ id: string }[]>(
      `SELECT id FROM seats WHERE "eventId" = $1 ORDER BY "row", "number" OFFSET 20 LIMIT 10`,
      [event.id],
    )
  ).map((row) => row.id);
  if (allSeatIds.length < 10) throw new Error('Test event needs at least 30 seats - run npm run seed');

  const pair = (index: number) => allSeatIds.slice(index * 2, index * 2 + 2);

  async function reserveAndPayUntilPaid(seatIds: string[], clientId: string) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      await resetSeats(seatIds);
      await reserve(event!.id, seatIds, clientId);
      const key = crypto.randomUUID();
      const result = await purchase(event!.id, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, key));
      if (result.status !== 402) return { key, result };
    }
    throw new Error(`${MAX_ATTEMPTS} declined payments in a row - check FakePaymentGateway`);
  }

  console.log(`Test event: ${event.name} (${event.id}), using seats 21-30\n`);

  try {
    {
      const clientId = crypto.randomUUID();
      const seatIds = pair(0);
      const { key, result } = await reserveAndPayUntilPaid(seatIds, clientId);
      const seats = await loadSeats(seatIds);
      check(
        'Purchase of reserved seats → 201 with purchaseId, seatIds and amount',
        result.status === 201 &&
          result.body.purchaseId !== undefined &&
          result.body.seatIds?.length === 2 &&
          result.body.quantity === 2,
        result,
      );
      check(
        'Purchased seats are sold, linked to the purchase, reservation cleared',
        seatIds.every((id) => {
          const seat = seats.get(id);
          return seat?.status === 'sold' && seat.purchaseId === result.body.purchaseId && seat.reservedBy === null;
        }),
        [...seats.values()],
      );

      const retry = await purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, key));
      check(
        'Retry with the same key → replayed, same purchaseId and seatIds',
        retry.status === 201 &&
          retry.replayed &&
          retry.body.purchaseId === result.body.purchaseId &&
          [...(retry.body.seatIds ?? [])].sort().join() === [...seatIds].sort().join(),
        retry,
      );

      const otherSeats = await purchase(event.id, { seatIds: pair(1), email: BUYER_EMAIL }, headersFor(clientId, key));
      check('Same key, different seats → 422', otherSeats.status === 422, otherSeats);
    }

    {
      const owner = crypto.randomUUID();
      const stranger = crypto.randomUUID();
      const seatIds = pair(1);
      await resetSeats(seatIds);
      await reserve(event.id, seatIds, owner);
      const result = await purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(stranger, crypto.randomUUID()));
      const seats = await loadSeats(seatIds);
      check(
        "Buying someone else's reservation → 409 with both seats, seats stay reserved by the owner",
        result.status === 409 &&
          result.body.unavailableSeatIds?.length === 2 &&
          seatIds.every((id) => seats.get(id)?.reservedBy === owner),
        { result, seats: [...seats.values()] },
      );
    }

    {
      const clientId = crypto.randomUUID();
      const seatIds = pair(1);
      await resetSeats(seatIds);
      await reserve(event.id, seatIds, clientId);
      await db.query(
        `UPDATE seats SET "reservedUntil" = now() - interval '1 second' WHERE id = ANY($1::uuid[])`,
        [seatIds],
      );
      const result = await purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID()));
      check('Expired reservation → 409', result.status === 409, result);
    }

    {
      const seatIds = pair(1);
      await resetSeats(seatIds);
      const result = await purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(crypto.randomUUID(), crypto.randomUUID()));
      check('Seats without any reservation → 409', result.status === 409, result);
    }

    {
      const owner = crypto.randomUUID();
      const thief = crypto.randomUUID();
      const seatIds = pair(2);
      let outcome: { result: Result; key: string } | null = null;

      for (let attempt = 0; attempt < MAX_ATTEMPTS && !outcome; attempt++) {
        await resetSeats(seatIds);
        await reserve(event.id, seatIds, owner);
        const key = crypto.randomUUID();
        const request = purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(owner, key));
        await sleep(PAYMENT_STARTED_AFTER_MS);
        await db.query(
          `UPDATE seats SET "reservedBy" = $2, "reservedUntil" = now() + interval '10 minutes'
           WHERE id = ANY($1::uuid[])`,
          [seatIds, thief],
        );
        const result = await request;
        if (result.status !== 402) outcome = { result, key };
      }

      if (!outcome) {
        check('Reservation lost during payment: got a non-402 response', false, {});
      } else {
        const seats = await loadSeats(seatIds);
        check(
          'Reservation lost during payment → 409 "during payment", payment refunded (see API log)',
          outcome.result.status === 409 &&
            String(outcome.result.body.message).includes('during payment') &&
            outcome.result.body.unavailableSeatIds?.length === 2,
          outcome.result,
        );
        check(
          'Reservation lost during payment → no purchase saved, seats not sold',
          (await countPurchasesWithKey(outcome.key)) === 0 &&
            seatIds.every((id) => seats.get(id)?.status === 'reserved' && seats.get(id)?.reservedBy === thief),
          [...seats.values()],
        );
      }
    }

    {
      const clientId = crypto.randomUUID();
      const seatIds = pair(3);
      let declined: Result | null = null;
      for (let attempt = 0; attempt < MAX_ATTEMPTS && !declined; attempt++) {
        await resetSeats(seatIds);
        await reserve(event.id, seatIds, clientId);
        const result = await purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID()));
        if (result.status === 402) declined = result;
      }
      const seats = await loadSeats(seatIds);
      check(
        'Declined payment → 402, seats stay reserved by the buyer',
        declined !== null &&
          seatIds.every((id) => seats.get(id)?.status === 'reserved' && seats.get(id)?.reservedBy === clientId),
        { declined, seats: [...seats.values()] },
      );
    }

    {
      const clientId = crypto.randomUUID();
      const seatIds = pair(4);
      await resetSeats(seatIds);
      await reserve(event.id, seatIds, clientId);
      const key = crypto.randomUUID();
      const all = await Promise.all(
        Array.from({ length: 20 }, () => purchase(event.id, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, key))),
      );
      const statuses = countStatuses(all);
      const processed = (statuses[201] ?? 0) + (statuses[402] ?? 0);
      check(
        'Concurrent, same key: 1 × (201 or 402) + 19 × 409',
        processed === 1 && statuses[409] === 19,
        { statuses },
      );
    }

    {
      const clientId = crypto.randomUUID();
      const seatIds = pair(4);
      const cases: [string, Promise<Result>, number][] = [
        ['missing Idempotency-Key', purchase(event.id, { seatIds, email: BUYER_EMAIL }, { 'X-Client-Id': clientId }), 400],
        ['missing X-Client-Id', purchase(event.id, { seatIds, email: BUYER_EMAIL }, { 'Idempotency-Key': crypto.randomUUID() }), 400],
        ['empty seatIds', purchase(event.id, { seatIds: [], email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID())), 400],
        ['quantity instead of seatIds', purchase(event.id, { quantity: 2, email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID())), 400],
        ['eventId is not a uuid', purchase('abc', { seatIds, email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID())), 400],
        ['missing event', purchase(MISSING_EVENT_ID, { seatIds, email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID())), 404],
        ['seat does not exist', purchase(event.id, { seatIds: [crypto.randomUUID()], email: BUYER_EMAIL }, headersFor(clientId, crypto.randomUUID())), 404],
      ];
      for (const [name, request, expected] of cases) {
        const result = await request;
        check(`Validation: ${name} → ${expected}`, result.status === expected, result);
      }
    }
  } finally {
    await resetSeats(allSeatIds);
    await db.destroy();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\nFailed: ${failures}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
