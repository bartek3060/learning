import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('idempotency_records')
@Index('idempotency_records_expires_at_idx', ['expiresAt'])
export class IdempotencyRecord {
  @PrimaryColumn({ type: 'text', name: 'key_hash' })
  keyHash!: string;

  @Column({ type: 'text' })
  key!: string;

  @Column({ type: 'text' })
  fingerprint!: string;

  @Column({ type: 'text', nullable: true })
  owner!: string | null;

  @Column({ type: 'json', nullable: true })
  response!: object | null;

  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt!: Date;
}
