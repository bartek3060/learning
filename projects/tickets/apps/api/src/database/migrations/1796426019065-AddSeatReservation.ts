import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSeatReservation1796426019065 implements MigrationInterface {
    name = 'AddSeatReservation1796426019065'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seats" ADD "reservedBy" uuid`);
        await queryRunner.query(`ALTER TABLE "seats" ADD "reservedUntil" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "seats" ADD CONSTRAINT "CHK_6d467621bff6217b6d38dfc02d" CHECK ("status" <> 'reserved' OR ("reservedBy" IS NOT NULL AND "reservedUntil" IS NOT NULL))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seats" DROP CONSTRAINT "CHK_6d467621bff6217b6d38dfc02d"`);
        await queryRunner.query(`ALTER TABLE "seats" DROP COLUMN "reservedUntil"`);
        await queryRunner.query(`ALTER TABLE "seats" DROP COLUMN "reservedBy"`);
    }

}
