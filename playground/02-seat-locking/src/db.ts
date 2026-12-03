import pg from "pg";

export const pool = new pg.Pool({
  connectionString: "postgres://lab:lab@localhost:5436/lab",
  max: 20,
});

export const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));
