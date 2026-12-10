import { useCallback, useReducer } from "react";
import { formatSeats } from "../../../lib/format";
import type { EventDto } from "../../events/api/get-events";
import { PurchaseConfirmation } from "../../purchases/components/purchase-confirmation";
import { PurchasePanel } from "../../purchases/components/purchase-panel";
import { useSeats } from "../api/get-seats";
import { useReleaseReservation } from "../api/release-reservation";
import { getUnavailableSeatIds, useReserveSeats } from "../api/reserve-seats";
import {
  initialReservationState,
  seatReservationReducer,
} from "../seat-reservation-reducer";
import { ReservationCountdown } from "./reservation-countdown";
import { SeatMap } from "./seat-map";

interface SeatReservationPanelProps {
  event: EventDto;
  onClose: () => void;
}

export function SeatReservationPanel({
  event,
  onClose,
}: SeatReservationPanelProps) {
  const seats = useSeats(event.id);
  const reserveSeats = useReserveSeats();
  const releaseReservation = useReleaseReservation();
  const [state, dispatch] = useReducer(
    seatReservationReducer,
    initialReservationState,
  );

  const expire = useCallback(
    () => dispatch({ type: "reservationExpired" }),
    [],
  );
  const reset = () => dispatch({ type: "reset" });

  const releaseAndClose = () =>
    releaseReservation.mutate(event.id, { onSettled: onClose });

  const selectedSeatIds =
    state.status === "selecting" || state.status === "reserving"
      ? state.selectedSeatIds
      : state.status === "purchased"
        ? []
        : state.seatIds;

  const reserve = () => {
    if (state.status !== "selecting") return;
    dispatch({ type: "reservationStarted" });
    reserveSeats.mutate(
      { eventId: event.id, seatIds: state.selectedSeatIds },
      {
        onSuccess: (data) =>
          dispatch({ type: "reservationSucceeded", ...data, now: Date.now() }),
        onError: (error) => {
          const unavailableSeatIds = getUnavailableSeatIds(error);
          dispatch(
            unavailableSeatIds
              ? { type: "reservationConflicted", unavailableSeatIds }
              : {
                  type: "reservationFailed",
                  message:
                    "Nie udało się zarezerwować miejsc. Spróbuj ponownie.",
                },
          );
        },
      },
    );
  };

  if (seats.isPending) {
    return <p className="mt-4 text-muted">Ładuję mapę sali…</p>;
  }

  if (seats.isError) {
    return <p className="mt-4 text-stamp">Nie udało się wczytać mapy sali.</p>;
  }

  return (
    <div className="mt-4 border-t border-ink/10 pt-4">
      <SeatMap
        seats={seats.data}
        selectedSeatIds={selectedSeatIds}
        disabled={state.status !== "selecting"}
        onToggle={(seatId) => dispatch({ type: "seatToggled", seatId })}
      />

      <div aria-live="polite">
        {state.status === "selecting" && state.error && (
          <p className="mt-3 text-stamp">{state.error}</p>
        )}
      </div>

      {(state.status === "selecting" || state.status === "reserving") && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <p className="text-muted">
            Wybrane:{" "}
            <span className="font-semibold text-ink">
              {formatSeats(selectedSeatIds.length)}
            </span>
          </p>
          <button
            type="button"
            onClick={reserve}
            disabled={
              state.status === "reserving" || selectedSeatIds.length === 0
            }
            className="rounded-md bg-ink px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {state.status === "reserving" ? "Rezerwuję…" : "Zarezerwuj"}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={state.status === "reserving"}
            className="text-muted underline underline-offset-4 disabled:opacity-40"
          >
            Anuluj
          </button>
        </div>
      )}

      {state.status === "held" && (
        <div className="mt-4">
          <ReservationCountdown expiresAt={state.expiresAt} onExpire={expire} />
          <PurchasePanel
            event={event}
            seatIds={state.seatIds}
            onCancel={releaseAndClose}
            onPurchased={(purchase) =>
              dispatch({ type: "purchaseSucceeded", purchase })
            }
            onStartOver={reset}
          />
        </div>
      )}

      {state.status === "purchased" && (
        <div className="mt-4 border-t border-ink/10 pt-4">
          <PurchaseConfirmation purchase={state.purchase} onBuyAgain={reset} />
        </div>
      )}

      {state.status === "expired" && (
        <div className="mt-4 flex flex-wrap items-center gap-4" role="status">
          <p>Rezerwacja wygasła, miejsca wróciły do puli.</p>
          <button
            type="button"
            onClick={reset}
            className="rounded-md bg-ink px-4 py-2 font-semibold text-white"
          >
            Wybierz ponownie
          </button>
        </div>
      )}
    </div>
  );
}
