import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { DATABASE_URL, DB_POOL_SIZE, QUERY_TIME_SECONDS } from '../config';
import { Event } from '../events/event';

@Injectable()
export class EventsRepository implements OnModuleDestroy {
  private readonly pool = new Pool({
    connectionString: DATABASE_URL,
    max: DB_POOL_SIZE,
  });
  private queries = 0;

  async findAll(): Promise<Event[]> {
    this.queries++;
    const result = await this.pool.query<Event>(
      `SELECT id, name, venue FROM events, pg_sleep($1) ORDER BY id`,
      [QUERY_TIME_SECONDS],
    );
    return result.rows;
  }

  getQueryCount(): number {
    return this.queries;
  }

  resetQueryCount(): void {
    this.queries = 0;
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
