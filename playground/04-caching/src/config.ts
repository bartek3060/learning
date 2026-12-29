export const API_PORT = 3004;
export const DATABASE_URL = 'postgres://lab:lab@localhost:5437/lab';
export const REDIS_URL = 'redis://localhost:6383';

export const DB_POOL_SIZE = 20;
export const QUERY_TIME_SECONDS = 0.2;

export const EVENTS_KEY = 'events';
export const EVENTS_LOCK_KEY = 'events:lock';

export const FRESH_MS = 2_000;
export const STALE_MS = 60_000;
export const LOCK_TTL_MS = 5_000;
export const LOCK_POLL_MS = 50;
