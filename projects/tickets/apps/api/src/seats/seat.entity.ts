import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

import { Event } from '../events/event.entity';
import { Purchase } from '../purchases/purchase.entity';

export enum SeatStatus {
  Available = 'available',
  Reserved = 'reserved',
  Sold = 'sold',
}

@Entity('seats')
@Unique(['eventId', 'row', 'number'])
@Check(
  `"status" <> 'reserved' OR ("reservedBy" IS NOT NULL AND "reservedUntil" IS NOT NULL)`,
)
export class Seat {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Event, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'eventId' })
  event!: Event;

  @Column({ type: 'uuid' })
  eventId!: string;

  @Column({ type: 'enum', enum: SeatStatus, default: SeatStatus.Available })
  status!: SeatStatus;

  @Column({ type: 'varchar', length: 3 })
  row!: string;

  @Column({ type: 'int' })
  @Check(`"number" > 0`)
  number!: number;

  @Column({ type: 'uuid', nullable: true })
  reservedBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reservedUntil!: Date | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  purchaseId!: string | null;

  @ManyToOne(() => Purchase, { nullable: true })
  @JoinColumn({ name: 'purchaseId' })
  purchase!: Purchase | null;
}
