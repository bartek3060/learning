import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api-client";
import { seatsQueryKey } from "./get-seats";

const releaseReservation = async (eventId: string): Promise<void> => {
  await api.delete(`/events/${eventId}/reservations`);
};

export const useReleaseReservation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: releaseReservation,
    onSettled: (_data, _error, eventId) =>
      queryClient.invalidateQueries({ queryKey: seatsQueryKey(eventId) }),
  });
};
