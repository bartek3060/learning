import { Seat, SeatStatus } from './seat.entity';

export const RESERVATION_TTL_SECONDS = 600;

export const isReservationExpired = (seat: Seat, now: Date): boolean =>
  seat.status === SeatStatus.Reserved &&
  seat.reservedUntil !== null &&
  seat.reservedUntil <= now;

export const isAvailableFor = (
  seat: Seat,
  clientId: string,
  now: Date,
): boolean =>
  seat.status === SeatStatus.Available ||
  (seat.status === SeatStatus.Reserved &&
    (seat.reservedBy === clientId || isReservationExpired(seat, now)));
