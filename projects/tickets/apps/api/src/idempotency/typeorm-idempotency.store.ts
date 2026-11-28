import { Injectable } from '@nestjs/common';
import {
  IdempotencyStorage,
  type IdempotencyAcquireResult,
  type IdempotencyStore,
  type IdempotencyStoredPayload,
} from '@nestjs/idempotency';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';

interface RecordRow {
  fingerprint: string;
  owner: string | null;
  response: IdempotencyStoredPayload | null;
}

const MAX_ACQUIRE_ATTEMPTS = 3;

@Injectable()
export class TypeOrmIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly dataSource: DataSource,
    storage: IdempotencyStorage,
  ) {
    storage.registerSource(this);
  }

  async acquire(
    key: string,
    owner: string,
    fingerprint: string,
    lockTtl: number,
  ): Promise<IdempotencyAcquireResult> {
    const keyHash = this.hash(key);

    for (let attempt = 0; attempt < MAX_ACQUIRE_ATTEMPTS; attempt++) {
      const inserted = await this.execute<{ owner: string }>(
        `INSERT INTO idempotency_records (key_hash, key, fingerprint, owner, response, expires_at)
         VALUES ($1, $2, $3, $4, NULL, now() + make_interval(secs => $5::double precision / 1000))
         ON CONFLICT (key_hash) DO UPDATE SET
           key = EXCLUDED.key,
           fingerprint = EXCLUDED.fingerprint,
           owner = EXCLUDED.owner,
           response = NULL,
           expires_at = EXCLUDED.expires_at
         WHERE idempotency_records.expires_at <= now()
         RETURNING owner`,
        [keyHash, key, fingerprint, owner, lockTtl],
      );

      if (inserted.records[0]?.owner === owner) {
        return { state: 'acquired' };
      }

      const existing = await this.execute<RecordRow>(
        `SELECT fingerprint, owner, response
         FROM idempotency_records
         WHERE key_hash = $1 AND expires_at > now()`,
        [keyHash],
      );
      const row = existing.records[0];

      if (!row) {
        continue;
      }

      if (row.owner !== null || row.response === null) {
        return { state: 'in-flight', fingerprint: row.fingerprint };
      }

      return {
        state: 'completed',
        fingerprint: row.fingerprint,
        response: row.response,
      };
    }

    throw new Error(`Could not acquire idempotency key after ${MAX_ACQUIRE_ATTEMPTS} attempts`);
  }

  async complete(
    key: string,
    owner: string,
    response: IdempotencyStoredPayload,
    ttl: number,
  ): Promise<boolean> {
    const result = await this.execute(
      `UPDATE idempotency_records
       SET owner = NULL,
           response = $3::json,
           expires_at = now() + make_interval(secs => $4::double precision / 1000)
       WHERE key_hash = $1 AND owner = $2 AND expires_at > now()`,
      [this.hash(key), owner, JSON.stringify(response), ttl],
    );
    return result.affected === 1;
  }

  async release(key: string, owner: string): Promise<boolean> {
    const result = await this.execute(
      `DELETE FROM idempotency_records
       WHERE key_hash = $1 AND owner = $2 AND expires_at > now()`,
      [this.hash(key), owner],
    );
    return result.affected === 1;
  }

  async extend(key: string, owner: string, lockTtl: number): Promise<boolean> {
    const result = await this.execute(
      `UPDATE idempotency_records
       SET expires_at = now() + make_interval(secs => $3::double precision / 1000)
       WHERE key_hash = $1 AND owner = $2 AND expires_at > now()`,
      [this.hash(key), owner, lockTtl],
    );
    return result.affected === 1;
  }

  async prune(limit = 1000): Promise<number> {
    const result = await this.execute(
      `DELETE FROM idempotency_records
       WHERE key_hash IN (
         SELECT key_hash FROM idempotency_records
         WHERE expires_at <= now()
         LIMIT $1
       )
       AND expires_at <= now()`,
      [limit],
    );
    return result.affected;
  }

  private hash(key: string): string {
    return createHash('sha256').update(key).digest('hex');
  }

  private async execute<T = unknown>(
    sql: string,
    params: unknown[],
  ): Promise<{ records: T[]; affected: number }> {
    const runner = this.dataSource.createQueryRunner();
    try {
      const result = (await runner.query(sql, params, true)) as {
        records?: T[];
        affected?: number;
      };
      return { records: result.records ?? [], affected: result.affected ?? 0 };
    } finally {
      await runner.release();
    }
  }
}
