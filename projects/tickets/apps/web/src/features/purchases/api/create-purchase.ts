import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/api-client";
import { seatsQueryKey } from "../../seats/api/get-seats";

export interface PurchaseDto {
  purchaseId: string;
  quantity: number;
  amountCents: number;
  seatIds: string[];
}

export interface CreatePurchaseInput {
  eventId: string;
  seatIds: string[];
  email: string;
  idempotencyKey: string;
}

const createPurchase = async ({
  eventId,
  seatIds,
  email,
  idempotencyKey,
}: CreatePurchaseInput): Promise<PurchaseDto> => {
  const response = await api.post<PurchaseDto>(
    `/events/${eventId}/purchases`,
    { seatIds, email },
    { headers: { "Idempotency-Key": idempotencyKey } },
  );
  return response.data;
};

export const useCreatePurchase = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createPurchase,
    onSettled: (_data, _error, { eventId }) =>
      queryClient.invalidateQueries({ queryKey: seatsQueryKey(eventId) }),
  });
};
