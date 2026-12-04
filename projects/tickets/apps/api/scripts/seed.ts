import 'dotenv/config';
import { DataSource } from 'typeorm';

type Layout = { rows: number; seatsPerRow: number };

const LAYOUTS: Layout[] = [
  { rows: 8, seatsPerRow: 12 },
  { rows: 5, seatsPerRow: 8 },
  { rows: 12, seatsPerRow: 20 },
];

const DEMO_EVENTS = [
  { name: 'Kwartet smyczkowy', venue: 'Filharmonia Łódzka', daysFromNow: 14, priceCents: 9900 },
  { name: 'Stand-up wieczorem', venue: 'Klub Wytwórnia', daysFromNow: 21, priceCents: 7900 },
  { name: 'Koncert noworoczny', venue: 'Spodek, Katowice', daysFromNow: 30, priceCents: 14900 },
];

async function ensureEvents(db: DataSource): Promise<void> {
  const [{ count }] = await db.query<{ count: string }[]>('SELECT count(*) FROM events');
  if (Number(count) > 0) {
    return;
  }

  for (const event of DEMO_EVENTS) {
    await db.query(
      `INSERT INTO events (name, venue, "startsAt", "priceCents")
       VALUES ($1, $2, now() + make_interval(days => $3), $4)`,
      [event.name, event.venue, event.daysFromNow, event.priceCents],
    );
  }
  console.log(`Created ${DEMO_EVENTS.length} demo events`);
}

async function seedSeats(db: DataSource): Promise<void> {
  const events = await db.query<{ id: string; name: string }[]>(
    'SELECT id, name FROM events ORDER BY "startsAt"',
  );

  for (const [index, event] of events.entries()) {
    const layout = LAYOUTS[index % LAYOUTS.length];
    const created = await db.query<{ id: string }[]>(
      `INSERT INTO seats ("eventId", "row", "number")
       SELECT $1, chr(64 + r), n
       FROM generate_series(1, $2::int) AS r, generate_series(1, $3::int) AS n
       ON CONFLICT ("eventId", "row", "number") DO NOTHING
       RETURNING id`,
      [event.id, layout.rows, layout.seatsPerRow],
    );
    console.log(
      `${event.name}: ${layout.rows} rows × ${layout.seatsPerRow} seats (${created.length} new)`,
    );
  }
}

async function main(): Promise<void> {
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await db.initialize();
  try {
    await ensureEvents(db);
    await seedSeats(db);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
