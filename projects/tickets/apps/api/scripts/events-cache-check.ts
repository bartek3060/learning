import 'dotenv/config';
import { Redis } from 'ioredis';
import { DataSource } from 'typeorm';

const API_URL = 'http://localhost:3000/api';
const MISSING_EVENT_ID = '00000000-0000-4000-8000-000000000000';
const CACHE_KEY = 'cache::cache:events';
const REMAINING_TTL_BELOW_THRESHOLD_MS = 60_000;
const CONCURRENT_REQUESTS = 50;
const WAIT_TIMEOUT_MS = 5_000;
const POLL_MS = 100;

type EventDto = { id: string; name: string };
type CacheEntry = { value: EventDto[]; expires: number };

let failures = 0;

function check(name: string, ok: boolean, details: unknown): void {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${name}`);
  if (!ok) console.log('   ', JSON.stringify(details));
}

async function listEvents(): Promise<{ status: number; body: string }> {
  const res = await fetch(`${API_URL}/events`);
  return { status: res.status, body: await res.text() };
}

async function listedName(eventId: string): Promise<string | undefined> {
  const { body } = await listEvents();
  return (JSON.parse(body) as EventDto[]).find((event) => event.id === eventId)?.name;
}

async function patchEvent(eventId: string, body: unknown): Promise<number> {
  const res = await fetch(`${API_URL}/events/${eventId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.status;
}

async function waitFor(condition: () => Promise<boolean>): Promise<boolean> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await condition()) return true;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
}

async function main(): Promise<void> {
  const db = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await db.initialize();
  const redis = new Redis(process.env.REDIS_URL ?? '');

  const [event] = await db.query<EventDto[]>(
    'SELECT id, name FROM events ORDER BY "startsAt" LIMIT 1',
  );
  if (!event) throw new Error('No events in the database - run npm run seed');
  const renameInDatabase = (name: string) =>
    db.query('UPDATE events SET name = $1 WHERE id = $2', [name, event.id]);

  console.log(`Test event: ${event.name} (${event.id})\n`);

  try {
    {
      await redis.del(CACHE_KEY);
      const all = await Promise.all(Array.from({ length: CONCURRENT_REQUESTS }, listEvents));
      check(
        `Empty cache, ${CONCURRENT_REQUESTS} concurrent requests → all 200 with the same list`,
        all.every((res) => res.status === 200) && new Set(all.map((res) => res.body)).size === 1,
        { statuses: all.map((res) => res.status) },
      );
      check('The list is stored in the cache', (await redis.exists(CACHE_KEY)) === 1, {});
    }

    {
      await renameInDatabase('Changed behind the API');
      const name = await listedName(event.id);
      check('Fresh entry → the list comes from the cache, not from the database', name === event.name, { name });
    }

    {
      const entry = JSON.parse((await redis.get(CACHE_KEY)) ?? 'null') as CacheEntry | null;
      const expires = Date.now() + REMAINING_TTL_BELOW_THRESHOLD_MS;
      if (entry) await redis.set(CACHE_KEY, JSON.stringify({ ...entry, expires }), 'KEEPTTL');
      const firstName = await listedName(event.id);
      const refreshed = await waitFor(
        async () => (await listedName(event.id)) === 'Changed behind the API',
      );
      check('Stale entry → old list is returned immediately', firstName === event.name, { firstName });
      check('Stale entry → refreshed in the background', refreshed, { refreshed });
    }

    {
      const status = await patchEvent(event.id, { name: 'Changed by PATCH' });
      const name = await listedName(event.id);
      check(
        'PATCH → 204 and the very next request returns the new name',
        status === 204 && name === 'Changed by PATCH',
        { status, name },
      );
    }

    {
      const cases: [string, Promise<number>, number][] = [
        ['empty body', patchEvent(event.id, {}), 400],
        ['unknown field', patchEvent(event.id, { startsAt: 'now' }), 400],
        ['negative price', patchEvent(event.id, { priceCents: -1 }), 400],
        ['eventId is not a uuid', patchEvent('abc', { name: 'x' }), 400],
        ['missing event', patchEvent(MISSING_EVENT_ID, { name: 'x' }), 404],
      ];
      for (const [name, request, expected] of cases) {
        const status = await request;
        check(`Validation: ${name} → ${expected}`, status === expected, { status });
      }
    }
  } finally {
    await renameInDatabase(event.name);
    await redis.del(CACHE_KEY);
    await redis.quit();
    await db.destroy();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\nFailed: ${failures}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
