import Fastify from "fastify";
import { pool } from "./db.js";
import * as reservations from "./reservations.js";

const variants: Record<string, reservations.ReserveSeat> = {
  naive: reservations.naive,
  "conditional-update": reservations.conditionalUpdate,
  optimistic: reservations.optimistic,
  "for-update": reservations.forUpdate,
  unique: reservations.unique,
};

const app = Fastify({ logger: false });

app.get("/health", async () => {
  await pool.query("SELECT 1");
  return { ok: true };
});

app.get<{ Params: { id: string } }>("/seats/:id", async (request) => {
  const result = await pool.query(
    "SELECT id, label, status, reserved_by, reserved_until, version FROM seats WHERE id = $1",
    [Number(request.params.id)],
  );
  const reservationsCount = await pool.query<{ count: string }>(
    "SELECT count(*) FROM reservations WHERE seat_id = $1",
    [Number(request.params.id)],
  );
  return {
    seat: result.rows[0] ?? null,
    reservations: Number(reservationsCount.rows[0]?.count ?? 0),
  };
});

app.post("/reset", async () => {
  await pool.query("DELETE FROM reservations");
  await pool.query(
    "UPDATE seats SET status = 'available', reserved_by = NULL, reserved_until = NULL, version = 0",
  );
  return { ok: true };
});

app.post<{ Params: { id: string; variant: string }; Body: { userId: string } }>(
  "/seats/:id/reserve/:variant",
  async (request, reply) => {
    const reserve = variants[request.params.variant];
    if (!reserve) {
      return reply.status(404).send({ error: "Unknown variant" });
    }

    const reserved = await reserve(Number(request.params.id), request.body.userId);
    if (!reserved) {
      return reply.status(409).send({ error: "Seat already taken" });
    }
    return reply.status(201).send({ reserved: true, userId: request.body.userId });
  },
);

await app.listen({ port: 3002 });
console.log("Listening on http://localhost:3002");
