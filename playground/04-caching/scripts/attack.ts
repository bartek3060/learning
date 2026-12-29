const API_URL = 'http://localhost:3004';
const VARIANTS = ['no-cache', 'cache-aside', 'with-lock', 'stale-while-revalidate'];

const REQUESTS_PER_SECOND = 200;
const DURATION_MS = 7_000;
const TICK_MS = 10;
const BUCKET_MS = 500;

type Sample = { startedAt: number; durationMs: number; status: number };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function send(variant: string, testStart: number): Promise<Sample> {
  const start = performance.now();
  const res = await fetch(`${API_URL}/events/${variant}`);
  await res.arrayBuffer();
  return {
    startedAt: start - testStart,
    durationMs: performance.now() - start,
    status: res.status,
  };
}

async function queryCount(): Promise<number> {
  const res = await fetch(`${API_URL}/lab/queries`);
  return ((await res.json()) as { queries: number }).queries;
}

function percentile(sorted: number[], fraction: number): number {
  return Math.round(sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0);
}

async function main(): Promise<void> {
  const variant = process.argv[2] ?? '';
  if (!VARIANTS.includes(variant)) {
    console.log(`Usage: npm run attack -- <${VARIANTS.join(' | ')}>`);
    process.exitCode = 1;
    return;
  }

  await fetch(`${API_URL}/lab/reset`, { method: 'POST' });
  console.log(`variant: ${variant}, ${REQUESTS_PER_SECOND} requests/s for ${DURATION_MS / 1000} s\n`);

  const requests: Promise<Sample>[] = [];
  const queriesAt: number[] = [0];
  const start = performance.now();

  while (performance.now() - start < DURATION_MS) {
    const elapsed = performance.now() - start;
    const due = Math.floor((elapsed / 1000) * REQUESTS_PER_SECOND) - requests.length;
    for (let i = 0; i < due; i++) requests.push(send(variant, start));
    if (elapsed >= queriesAt.length * BUCKET_MS) queriesAt.push(await queryCount());
    await sleep(TICK_MS);
  }
  queriesAt.push(await queryCount());

  const samples = await Promise.all(requests);
  const totalQueries = await queryCount();

  console.log('  time    DB queries  slowest response');
  for (let i = 0; i < DURATION_MS / BUCKET_MS; i++) {
    const inBucket = samples.filter((sample) => Math.floor(sample.startedAt / BUCKET_MS) === i);
    const slowest = Math.round(Math.max(0, ...inBucket.map((sample) => sample.durationMs)));
    const queries = (queriesAt[i + 1] ?? totalQueries) - (queriesAt[i] ?? 0);
    const time = ((i * BUCKET_MS) / 1000).toFixed(1);
    console.log(`  ${time} s  ${String(queries).padStart(10)}  ${String(slowest).padStart(13)} ms`);
  }

  const durations = samples.map((sample) => sample.durationMs).sort((a, b) => a - b);
  const statuses = samples.reduce<Record<number, number>>((acc, { status }) => {
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});

  console.log('\nstatuses:', statuses);
  console.log(`DB queries in total: ${totalQueries} for ${samples.length} requests`);
  console.log(
    `response time: median ${percentile(durations, 0.5)} ms, p95 ${percentile(durations, 0.95)} ms, p99 ${percentile(durations, 0.99)} ms, max ${percentile(durations, 1)} ms`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
