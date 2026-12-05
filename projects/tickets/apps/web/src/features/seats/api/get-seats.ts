import { useQuery } from "@tanstack/react-query";
import { api } from "../../../lib/api-client";

export type SeatStatus = "available" | "reserved" | "sold";

export interface SeatDto {
  id: string;
  row: string;
  number: number;
  status: SeatStatus;
}

const SEATS_REFRESH_MS = 5_000;

const getSeats = async ({
  eventId,
  signal,
}: {
  eventId: string;
  signal: AbortSignal;
}): Promise<SeatDto[]> => {
  const response = await api.get<SeatDto[]>(`/events/${eventId}/seats`, {
    signal,
  });
  return response.data;
};

export const seatsQueryKey = (eventId: string) => ["events", eventId, "seats"];

export const useSeats = (eventId: string) =>
  useQuery({
    queryKey: seatsQueryKey(eventId),
    queryFn: ({ signal }) => getSeats({ eventId, signal }),
    refetchInterval: SEATS_REFRESH_MS,
  });
