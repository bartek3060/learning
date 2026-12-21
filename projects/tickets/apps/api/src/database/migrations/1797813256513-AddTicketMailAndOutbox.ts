import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTicketMailAndOutbox1797813256513 implements MigrationInterface {
    name = 'AddTicketMailAndOutbox1797813256513'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "outbox_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" character varying(30) NOT NULL, "payload" jsonb NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "processedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_0171348f527c64b137e4d4f5b66" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_06a496ab0cacb3e93be5ee68df" ON "outbox_messages"  ("createdAt") WHERE "processedAt" IS NULL`);
        await queryRunner.query(`ALTER TABLE "purchases" ADD "email" text`);
        await queryRunner.query(`UPDATE "purchases" SET "email" = 'unknown@example.com' WHERE "email" IS NULL`);
        await queryRunner.query(`ALTER TABLE "purchases" ALTER COLUMN "email" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "purchases" ADD "ticketSentAt" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "purchases" DROP COLUMN "ticketSentAt"`);
        await queryRunner.query(`ALTER TABLE "purchases" DROP COLUMN "email"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_06a496ab0cacb3e93be5ee68df"`);
        await queryRunner.query(`DROP TABLE "outbox_messages"`);
    }

}
