import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReplaceIdempotencyKeys1795874570035 implements MigrationInterface {
  name = 'ReplaceIdempotencyKeys1795874570035';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "idempotency_records" ("key_hash" text NOT NULL, "key" text NOT NULL, "fingerprint" text NOT NULL, "owner" text, "response" json, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_9245df25a4e2f5b4669204cf823" PRIMARY KEY ("key_hash"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idempotency_records_expires_at_idx" ON "idempotency_records"  ("expires_at") `,
    );
    await queryRunner.query(`DROP TABLE "idempotency_keys"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "idempotency_keys" ("key" character varying(255) NOT NULL, "requestHash" text NOT NULL, "response" jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "statusCode" integer, CONSTRAINT "PK_0afd83cbf08c9d12089a9bffc5e" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idempotency_records_expires_at_idx"`,
    );
    await queryRunner.query(`DROP TABLE "idempotency_records"`);
  }
}
