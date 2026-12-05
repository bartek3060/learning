import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { api } from "../../../lib/api-client";
import { seatsQueryKey } from "./get-seats";

export interface ReservationDto {
  seatIds: string[];
  expiresInSeconds: number;
}

export interface ReserveSeatsInput {
  eventId: string;
  seatIds: string[];
}

const reserveSeats = async ({
  eventId,
  seatIds,
}: ReserveSeatsInput): Promise<ReservationDto> => {
  const response = await api.post<ReservationDto>(
    `/events/${eventId}/reservations`,
    { seatIds },
  );
  return response.data;
};

export const useReserveSeats = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: reserveSeats,
    onSettled: (_data, _error, { eventId }) =>
      queryClient.invalidateQueries({ queryKey: seatsQueryKey(eventId) }),
  });
};

export function getUnavailableSeatIds(error: unknown): string[] | null {
  if (!isAxiosError<{ unavailableSeatIds?: string[] }>(error)) {
    return null;
  }
  if (error.response?.status !== 409) {
    return null;
  }
  return error.response.data.unavailableSeatIds ?? [];
}
