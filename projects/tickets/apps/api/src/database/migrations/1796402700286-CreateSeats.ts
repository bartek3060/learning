import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSeats1796402700286 implements MigrationInterface {
    name = 'CreateSeats1796402700286'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."seats_status_enum" AS ENUM('available', 'reserved', 'sold')`);
        await queryRunner.query(`CREATE TABLE "seats" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "eventId" uuid NOT NULL, "status" "public"."seats_status_enum" NOT NULL DEFAULT 'available', "row" character varying(3) NOT NULL, "number" integer NOT NULL, CONSTRAINT "UQ_513f886d9352c280f8039c97e64" UNIQUE ("eventId", "row", "number"), CONSTRAINT "CHK_627e3b15c81e41902b68d926f1" CHECK ("number" > 0), CONSTRAINT "PK_3fbc74bb4638600c506dcb777a7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "seats" ADD CONSTRAINT "FK_6210375248736d2a49320300506" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seats" DROP CONSTRAINT "FK_6210375248736d2a49320300506"`);
        await queryRunner.query(`DROP TABLE "seats"`);
        await queryRunner.query(`DROP TYPE "public"."seats_status_enum"`);
    }

}
