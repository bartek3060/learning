import 'dotenv/config';
import { DataSource } from 'typeorm';

const API_URL = 'http://localhost:3000/api';
const MISSING_EVENT_ID = '00000000-0000-4000-8000-000000000000';
const OVERLAP_ROUNDS = 5;
const OVERLAP_CLIENTS = 30;

type ReservationBody = {
  seatIds?: string[];
  expiresInSeconds?: number;
  unavailableSeatIds?: string[];
  message?: string | string[];
};

type Result = { status: number; clientId: string | null; body: ReservationBody };

type SeatRow = { id: string; status: string; reservedBy: string | null };

let failures = 0;

function check(name: string, ok: boolean, details: unknown): void {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${name}`);
  if (!ok) console.log('   ', JSON.stringify(details));
}

async function reserve(
  eventId: string,
  body: Record<string, unknown>,
  clientId: string | null,
): Promise<Result> {
  const res = await fetch(`${API_URL}/events/${eventId}/reservations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(clientId ? { 'X-Client-Id': clientId } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, clientId, body: (await res.json()) as ReservationBody };
}

async function release(eventId: string, clientId: string | null): Promise<number> {
  const res = await fetch(`${API_URL}/events/${eventId}/reservations`, {
    method: 'DELETE',
    headers: clientId ? { 'X-Client-Id': clientId } : {},
  });
  return res.status;
}

const reserveAs = (eventId: string, seatIds: string[], clientId = crypto.randomUUID()) =>
  reserve(eventId, { seatIds }, clientId);

function countStatuses(results: Result[]): Record<number, number> {
  return results.reduce<Record<number, number>>((acc, { status }) => {
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
}

async function resetSeats(db: DataSource, seatIds: string[]): Promise<void> {
  await db.query(
    `UPDATE seats SET status = 'available', "reservedBy" = NULL, "reservedUntil" = NULL
     WHERE id = ANY($1::uuid[])`,
    [seatIds],
  );
}

async function loadSeats(db: DataSource, seatIds: string[]): Promise<Map<string, SeatRow>> {
  const rows = await db.query<SeatRow[]>(
    `SELECT id, status, "reservedBy" FROM seats WHERE id = ANY($1::uuid[])`,
    [seatIds],
  );
  return new Map(rows.map((row) => [row.id, row]));
}

async function getSeatStatus(eventId: string, seatId: string): Promise<string | undefined> {
  const res = await fetch(`${API_URL}/events/${eventId}/seats`);
  const seats = (await res.json()) as { id: string; status: string }[];
  return seats.find((seat) => seat.id === seatId)?.status;
}

async function main(): Promise<void> {
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await db.initialize();

  const events = await db.query<{ id: string; name: string }[]>(
    'SELECT id, name FROM events ORDER BY "startsAt"',
  );
  const event = events[0];
  if (!event) throw new Error('No events in the database - run npm run seed');

  const seatIds = (
    await db.query<{ id: string }[]>(
      `SELECT id FROM seats WHERE "eventId" = $1 ORDER BY "row", "number" LIMIT 8`,
      [event.id],
    )
  ).map((row) => row.id);
  if (seatIds.length < 8) throw new Error('Test event needs at least 8 seats - run npm run seed');

  const otherEvent = events[1];
  const otherSeatId = otherEvent
    ? (
        await db.query<{ id: string }[]>(
          `SELECT id FROM seats WHERE "eventId" = $1 LIMIT 1`,
          [otherEvent.id],
        )
      )[0]?.id
    : undefined;

  console.log(`Test event: ${event.name} (${event.id}), using its first ${seatIds.length} seats\n`);

  try {
    {
      await resetSeats(db, seatIds);
      const target = seatIds.slice(0, 2);
      const all = await Promise.all(Array.from({ length: 20 }, () => reserveAs(event.id, target)));
      const statuses = countStatuses(all);
      const winner = all.find((r) => r.status === 201);
      const seats = await loadSeats(db, target);
      check(
        'Concurrent, same 2 seats: 1 × 201 + 19 × 409',
        statuses[201] === 1 && statuses[409] === 19,
        { statuses },
      );
      check(
        'Concurrent, same 2 seats: both seats belong to the winner',
        winner !== undefined &&
          target.every((id) => seats.get(id)?.status === 'reserved' && seats.get(id)?.reservedBy === winner.clientId),
        { winner: winner?.clientId, seats: [...seats.values()] },
      );
      check(
        'Winner gets seatIds and expiresInSeconds = 600',
        winner?.body.expiresInSeconds === 600 && winner.body.seatIds?.length === 2,
        winner?.body,
      );
      const loser = all.find((r) => r.status === 409);
      check(
        '409 lists the unavailable seats',
        loser?.body.unavailableSeatIds?.length === 2,
        loser?.body,
      );
    }

    {
      const problems: unknown[] = [];
      for (let round = 0; round < OVERLAP_ROUNDS; round++) {
        await resetSeats(db, seatIds);
        const requests = Array.from({ length: OVERLAP_CLIENTS }, (_, i) => {
          const start = i % (seatIds.length - 2);
          const window = seatIds.slice(start, start + 3);
          return reserveAs(event.id, i % 2 === 0 ? window : [...window].reverse());
        });
        const all = await Promise.all(requests);
        const seats = await loadSeats(db, seatIds);
        const statuses = countStatuses(all);
        const unexpected = all.filter((r) => r.status !== 201 && r.status !== 409);
        const winnersOwnTheirSeats = all
          .filter((r) => r.status === 201)
          .every((r) => r.body.seatIds?.every((id) => seats.get(id)?.reservedBy === r.clientId));
        if (unexpected.length > 0 || !winnersOwnTheirSeats) {
          problems.push({ round, statuses, unexpected: unexpected.map((r) => r.body) });
        }
      }
      check(
        `Overlapping 3-seat windows, ${OVERLAP_ROUNDS} × ${OVERLAP_CLIENTS} clients: no 500/deadlock, every winner owns all its seats`,
        problems.length === 0,
        problems,
      );
    }

    {
      await resetSeats(db, seatIds);
      const clientId = crypto.randomUUID();
      const first = await reserveAs(event.id, [seatIds[0]], clientId);
      const second = await reserveAs(event.id, [seatIds[0]], clientId);
      check(
        'Same client reserves the same seat twice → 201, 201',
        first.status === 201 && second.status === 201,
        { first: first.status, second: second.status },
      );
    }

    {
      await resetSeats(db, seatIds);
      const first = await reserveAs(event.id, [seatIds[0]]);
      await db.query(
        `UPDATE seats SET "reservedUntil" = now() - interval '1 second' WHERE id = $1`,
        [seatIds[0]],
      );
      const statusAfterExpiry = await getSeatStatus(event.id, seatIds[0]);
      const takeover = await reserveAs(event.id, [seatIds[0]]);
      const seats = await loadSeats(db, [seatIds[0]]);
      check(
        'Expired reservation: GET seats shows it as available',
        first.status === 201 && statusAfterExpiry === 'available',
        { first: first.status, statusAfterExpiry },
      );
      check(
        'Expired reservation: another client takes the seat over → 201',
        takeover.status === 201 && seats.get(seatIds[0])?.reservedBy === takeover.clientId,
        { takeover: takeover.status, seat: seats.get(seatIds[0]) },
      );
    }

    {
      await resetSeats(db, seatIds);
      await db.query(`UPDATE seats SET status = 'sold' WHERE id = $1`, [seatIds[0]]);
      const result = await reserveAs(event.id, [seatIds[0], seatIds[1]]);
      const seats = await loadSeats(db, [seatIds[1]]);
      check(
        'Sold seat → 409 with only the sold seat listed, nothing reserved',
        result.status === 409 &&
          result.body.unavailableSeatIds?.length === 1 &&
          result.body.unavailableSeatIds[0] === seatIds[0] &&
          seats.get(seatIds[1])?.status === 'available',
        { result, seat: seats.get(seatIds[1]) },
      );
    }

    {
      await resetSeats(db, seatIds);
      const owner = crypto.randomUUID();
      const stranger = crypto.randomUUID();
      const target = seatIds.slice(0, 2);
      await db.query(`UPDATE seats SET status = 'sold' WHERE id = $1`, [seatIds[2]]);
      const reserved = await reserveAs(event.id, target, owner);
      const strangerRelease = await release(event.id, stranger);
      const afterStranger = await loadSeats(db, target);
      const ownerRelease = await release(event.id, owner);
      const afterOwner = await loadSeats(db, [...target, seatIds[2]]);
      const secondRelease = await release(event.id, owner);
      const missingHeader = await release(event.id, null);
      check(
        "Release: another client's DELETE → 204 and my seats stay reserved",
        reserved.status === 201 &&
          strangerRelease === 204 &&
          target.every((id) => afterStranger.get(id)?.reservedBy === owner),
        { reserved: reserved.status, strangerRelease, seats: [...afterStranger.values()] },
      );
      check(
        'Release: owner DELETE → 204, seats available, sold seat untouched',
        ownerRelease === 204 &&
          target.every((id) => afterOwner.get(id)?.status === 'available' && afterOwner.get(id)?.reservedBy === null) &&
          afterOwner.get(seatIds[2])?.status === 'sold',
        { ownerRelease, seats: [...afterOwner.values()] },
      );
      check(
        'Release: second DELETE is idempotent → 204',
        secondRelease === 204,
        { secondRelease },
      );
      check('Release: missing X-Client-Id → 400', missingHeader === 400, { missingHeader });
    }

    {
      await resetSeats(db, seatIds);
      const clientId = crypto.randomUUID();
      const cases: [string, Promise<Result>, number][] = [
        ['missing X-Client-Id', reserve(event.id, { seatIds: [seatIds[0]] }, null), 400],
        ['X-Client-Id is not a uuid', reserve(event.id, { seatIds: [seatIds[0]] }, 'abc'), 400],
        ['empty seatIds', reserve(event.id, { seatIds: [] }, clientId), 400],
        ['duplicated seatIds', reserve(event.id, { seatIds: [seatIds[0], seatIds[0]] }, clientId), 400],
        ['11 seats', reserve(event.id, { seatIds: Array.from({ length: 11 }, () => crypto.randomUUID()) }, clientId), 400],
        ['seatId is not a uuid', reserve(event.id, { seatIds: ['abc'] }, clientId), 400],
        ['eventId is not a uuid', reserve('abc', { seatIds: [seatIds[0]] }, clientId), 400],
        ['missing event', reserve(MISSING_EVENT_ID, { seatIds: [seatIds[0]] }, clientId), 404],
        ['seat does not exist', reserve(event.id, { seatIds: [crypto.randomUUID()] }, clientId), 404],
      ];
      if (otherSeatId) {
        cases.push(['seat from another event', reserve(event.id, { seatIds: [otherSeatId] }, clientId), 404]);
      }
      for (const [name, request, expected] of cases) {
        const result = await request;
        check(`Validation: ${name} → ${expected}`, result.status === expected, result);
      }
    }
  } finally {
    await resetSeats(db, seatIds);
    await db.destroy();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\nFailed: ${failures}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
