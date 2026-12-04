import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

import { Event } from '../events/event.entity';

export enum SeatStatus {
  Available = 'available',
  Reserved = 'reserved',
  Sold = 'sold',
}

@Entity('seats')
@Unique(['eventId', 'row', 'number'])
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
}
