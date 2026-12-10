import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSeatPurchase1796939103765 implements MigrationInterface {
    name = 'AddSeatPurchase1796939103765'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seats" ADD "purchaseId" uuid`);
        await queryRunner.query(`CREATE INDEX "IDX_c4f47d77aac4a536b66adb4e88" ON "seats"  ("purchaseId") `);
        await queryRunner.query(`ALTER TABLE "seats" ADD CONSTRAINT "FK_c4f47d77aac4a536b66adb4e886" FOREIGN KEY ("purchaseId") REFERENCES "purchases"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seats" DROP CONSTRAINT "FK_c4f47d77aac4a536b66adb4e886"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c4f47d77aac4a536b66adb4e88"`);
        await queryRunner.query(`ALTER TABLE "seats" DROP COLUMN "purchaseId"`);
    }

}
