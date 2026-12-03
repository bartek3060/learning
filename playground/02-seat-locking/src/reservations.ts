import pg from "pg";
import { pool, sleep } from "./db.js";

export type ReserveSeat = (seatId: number, userId: string) => Promise<boolean>;

const THINKING_TIME_MS = 50;
const UNIQUE_VIOLATION = "23505";

const inTransaction = async <T>(
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const naive: ReserveSeat = async (seatId, userId) => {
  const result = await pool.query<{ id: number }>(
    "SELECT id FROM seats WHERE id = $1 AND status = 'available'",
    [seatId],
  );
  if (result.rows.length === 0) {
    return false;
  }

  await sleep(THINKING_TIME_MS);

  await pool.query(
    "UPDATE seats SET status = 'reserved', reserved_by = $1 WHERE id = $2",
    [userId, seatId],
  );
  return true;
};

export const conditionalUpdate: ReserveSeat = async (seatId, userId) => {
  await sleep(THINKING_TIME_MS);

  const result = await pool.query(
    "UPDATE seats SET status = 'reserved', reserved_by = $1 WHERE id = $2 AND status = 'available'",
    [userId, seatId],
  );
  return result.rowCount === 1;
};

export const optimistic: ReserveSeat = async (seatId, userId) => {
  const result = await pool.query<{ version: number }>(
    "SELECT version FROM seats WHERE id = $1 AND status = 'available'",
    [seatId],
  );
  const seat = result.rows[0];
  if (!seat) {
    return false;
  }

  await sleep(THINKING_TIME_MS);

  const update = await pool.query(
    "UPDATE seats SET status = 'reserved', reserved_by = $1, version = version + 1 WHERE id = $2 AND version = $3",
    [userId, seatId, seat.version],
  );
  return update.rowCount === 1;
};

export const forUpdate: ReserveSeat = (seatId, userId) =>
  inTransaction(async (client) => {
    const result = await client.query<{ status: string }>(
      "SELECT status FROM seats WHERE id = $1 FOR UPDATE",
      [seatId],
    );
    if (result.rows[0]?.status !== "available") {
      return false;
    }

    await sleep(THINKING_TIME_MS);

    await client.query(
      "UPDATE seats SET status = 'reserved', reserved_by = $1 WHERE id = $2",
      [userId, seatId],
    );
    await client.query(
      "INSERT INTO reservations (seat_id, user_id) VALUES ($1, $2)",
      [seatId, userId],
    );
    return true;
  });

export const unique: ReserveSeat = async (seatId, userId) => {
  try {
    return await inTransaction(async (client) => {
      await client.query(
        "INSERT INTO reservations (seat_id, user_id) VALUES ($1, $2)",
        [seatId, userId],
      );

      await sleep(THINKING_TIME_MS);

      await client.query(
        "UPDATE seats SET status = 'reserved', reserved_by = $1 WHERE id = $2",
        [userId, seatId],
      );
      return true;
    });
  } catch (error) {
    if (error instanceof pg.DatabaseError && error.code === UNIQUE_VIOLATION) {
      return false;
    }
    throw error;
  }
};
