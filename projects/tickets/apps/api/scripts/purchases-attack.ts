const API_URL = 'http://localhost:3000/api';
const MISSING_EVENT_ID = '00000000-0000-4000-8000-000000000000';
const MAX_ATTEMPTS = 30;

type PurchaseBody = {
  purchaseId?: string;
  quantity?: number;
  amountCents?: number;
  message?: string | string[];
};

type Result = { status: number; replayed: boolean; body: PurchaseBody };

let failures = 0;

function check(name: string, ok: boolean, details: unknown): void {
  if (!ok) failures++;
  console.log(`${ok ? '✅' : '❌'} ${name}`);
  if (!ok) console.log('   ', JSON.stringify(details));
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

const withKey = (key: string) => ({ 'Idempotency-Key': key });

function countStatuses(results: Result[]): Record<number, number> {
  return results.reduce<Record<number, number>>((acc, { status }) => {
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});
}

function uniquePurchaseIds(results: Result[]): Set<string> {
  return new Set(
    results
      .map((r) => r.body.purchaseId)
      .filter((id): id is string => id !== undefined),
  );
}

async function purchaseUntilPaid(
  eventId: string,
  quantity: number,
): Promise<{ key: string; result: Result }> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const key = crypto.randomUUID();
    const result = await purchase(eventId, { quantity }, withKey(key));
    if (result.status !== 402) return { key, result };
  }
  throw new Error(`${MAX_ATTEMPTS} declined payments in a row - check FakePaymentGateway`);
}

async function purchaseUntilDeclined(eventId: string): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const key = crypto.randomUUID();
    const result = await purchase(eventId, { quantity: 1 }, withKey(key));
    if (result.status === 402) return key;
  }
  return null;
}

async function main(): Promise<void> {
  const eventsRes = await fetch(`${API_URL}/events`);
  const events = (await eventsRes.json()) as { id: string; name: string }[];
  const event = events[0];
  if (!event) throw new Error('No events in the database');
  console.log(`Test event: ${event.name} (${event.id})\n`);

  {
    const { key, result: first } = await purchaseUntilPaid(event.id, 2);
    const retries: Result[] = [];
    for (let i = 0; i < 5; i++) retries.push(await purchase(event.id, { quantity: 2 }, withKey(key)));
    const all = [first, ...retries];
    check(
      'Sequential: 6 × 201, single purchaseId',
      all.every((r) => r.status === 201) && uniquePurchaseIds(all).size === 1,
      { statuses: countStatuses(all), ids: [...uniquePurchaseIds(all)] },
    );
    check(
      'Sequential: first response is not replayed, retries are (Idempotent-Replayed: true)',
      !first.replayed && retries.every((r) => r.replayed),
      { first: first.replayed, retries: retries.map((r) => r.replayed) },
    );
  }

  {
    const key = crypto.randomUUID();
    const all = await Promise.all(
      Array.from({ length: 20 }, () => purchase(event.id, { quantity: 1 }, withKey(key))),
    );
    const statuses = countStatuses(all);
    const processed = (statuses[201] ?? 0) + (statuses[402] ?? 0);
    check(
      'Concurrent: 1 × (201 or 402) + 19 × 409, at most one purchaseId',
      processed === 1 && statuses[409] === 19 && uniquePurchaseIds(all).size <= 1,
      { statuses },
    );
  }

  {
    const { key } = await purchaseUntilPaid(event.id, 2);
    const other = await purchase(event.id, { quantity: 5 }, withKey(key));
    check('Same key, different quantity → 422', other.status === 422, other);
  }

  {
    const key = await purchaseUntilDeclined(event.id);
    if (key === null) {
      check(`Declined payment: got a 402 within ${MAX_ATTEMPTS} attempts`, false, {});
    } else {
      const retry = await purchase(event.id, { quantity: 1 }, withKey(key));
      check(
        'Declined payment is final for its key: retry → replayed 402',
        retry.status === 402 && retry.replayed,
        { status: retry.status, replayed: retry.replayed },
      );
    }
  }

  {
    const cases: [string, Promise<Result>][] = [
      ['missing header', purchase(event.id, { quantity: 1 }, {})],
      ['quantity = 0', purchase(event.id, { quantity: 0 }, withKey(crypto.randomUUID()))],
      ['quantity = 11', purchase(event.id, { quantity: 11 }, withKey(crypto.randomUUID()))],
      ['extra amountCents field', purchase(event.id, { quantity: 1, amountCents: 1 }, withKey(crypto.randomUUID()))],
      ['eventId is not a uuid', purchase('abc', { quantity: 1 }, withKey(crypto.randomUUID()))],
    ];
    for (const [name, request] of cases) {
      const result = await request;
      check(`Validation: ${name} → 400`, result.status === 400, result);
    }
  }

  {
    const key = crypto.randomUUID();
    const first = await purchase(MISSING_EVENT_ID, { quantity: 1 }, withKey(key));
    const retry = await purchase(MISSING_EVENT_ID, { quantity: 1 }, withKey(key));
    check(
      'Missing event → 404, retry → replayed 404',
      first.status === 404 && retry.status === 404 && retry.replayed,
      { first: first.status, retry: retry.status, replayed: retry.replayed },
    );
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\nFailed: ${failures}`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
