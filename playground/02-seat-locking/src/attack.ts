const API_URL = "http://localhost:3002";
const SEAT_ID = 1;
const USERS = 50;

const variant = process.argv[2];
if (!variant) {
  console.error("Usage: npm run attack -- <naive|conditional-update|optimistic|for-update|unique>");
  process.exit(1);
}

await fetch(`${API_URL}/reset`, { method: "POST" });

const started = performance.now();
const results = await Promise.all(
  Array.from({ length: USERS }, async (_, i) => {
    const userId = `user-${i + 1}`;
    const res = await fetch(`${API_URL}/seats/${SEAT_ID}/reserve/${variant}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    return { userId, status: res.status };
  }),
);
const durationMs = Math.round(performance.now() - started);

const statuses = results.reduce<Record<number, number>>((acc, { status }) => {
  acc[status] = (acc[status] ?? 0) + 1;
  return acc;
}, {});
const winners = results.filter((r) => r.status === 201).map((r) => r.userId);

const state = (await (await fetch(`${API_URL}/seats/${SEAT_ID}`)).json()) as {
  seat: { reserved_by: string | null } | null;
  reservations: number;
};
const owner = state.seat?.reserved_by ?? null;

console.log(`variant: ${variant}`);
console.log(`time for ${USERS} requests: ${durationMs} ms`);
console.log("statuses:", statuses);
console.log(`users told "you got the seat": ${winners.length}`);
console.log(`seat owner in the database: ${owner}`);
console.log(`rows in reservations: ${state.reservations}`);
console.log(
  winners.length === 1 && (owner === winners[0] || state.reservations === 1)
    ? "\nOK: exactly one winner."
    : "\nPROBLEM: the seat was sold more than once (or the winner is not the owner).",
);
