import { isAxiosError } from "axios";

export interface PurchaseError {
  message: string;
  canRetry: boolean;
  retryWithNewKey: boolean;
  reservationLost: boolean;
}

export function getPurchaseError(error: unknown): PurchaseError {
  if (
    !isAxiosError<{ unavailableSeatIds?: string[] }>(error) ||
    !error.response
  ) {
    return {
      message: "Nie udało się połączyć z serwerem.",
      canRetry: true,
      retryWithNewKey: false,
      reservationLost: false,
    };
  }

  switch (error.response.status) {
    case 402:
      return {
        message:
          "Płatność została odrzucona. Spróbuj ponownie albo użyj innej karty.",
        canRetry: true,
        retryWithNewKey: true,
        reservationLost: false,
      };
    case 409:
      if (error.response.data.unavailableSeatIds) {
        return {
          message:
            "Rezerwacja wygasła i ktoś inny zajął te miejsca. Jeśli płatność przeszła, pieniądze wrócą na konto. Wybierz miejsca ponownie.",
          canRetry: false,
          retryWithNewKey: false,
          reservationLost: true,
        };
      }
      return {
        message: "Płatność jest w trakcie. Sprawdź za chwilę.",
        canRetry: true,
        retryWithNewKey: false,
        reservationLost: false,
      };
    case 404:
      return {
        message: "To wydarzenie nie jest już dostępne.",
        canRetry: false,
        retryWithNewKey: false,
        reservationLost: false,
      };
    default:
      return {
        message: "Coś poszło nie tak. Spróbuj ponownie.",
        canRetry: true,
        retryWithNewKey: false,
        reservationLost: false,
      };
  }
}
