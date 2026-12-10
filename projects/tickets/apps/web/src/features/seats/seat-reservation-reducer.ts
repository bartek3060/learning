import type { PurchaseDto } from "../purchases/api/create-purchase";

export type ReservationState =
  | { status: "selecting"; selectedSeatIds: string[]; error: string | null }
  | { status: "reserving"; selectedSeatIds: string[] }
  | { status: "held"; seatIds: string[]; expiresAt: number }
  | { status: "expired"; seatIds: string[] }
  | { status: "purchased"; purchase: PurchaseDto };

export type ReservationAction =
  | { type: "seatToggled"; seatId: string }
  | { type: "reservationStarted" }
  | {
      type: "reservationSucceeded";
      seatIds: string[];
      expiresInSeconds: number;
      now: number;
    }
  | { type: "reservationConflicted"; unavailableSeatIds: string[] }
  | { type: "reservationFailed"; message: string }
  | { type: "reservationExpired" }
  | { type: "reset" }
  | { type: "purchaseSucceeded"; purchase: PurchaseDto };

export const initialReservationState: ReservationState = {
  status: "selecting",
  selectedSeatIds: [],
  error: null,
};

const MAX_SEATS = 10;

export const seatReservationReducer = (
  state: ReservationState,
  action: ReservationAction,
): ReservationState => {
  switch (action.type) {
    case "seatToggled": {
      if (state.status !== "selecting") return state;
      const selectedSeatIds = state.selectedSeatIds.includes(action.seatId)
        ? state.selectedSeatIds.filter((id) => id !== action.seatId)
        : [...state.selectedSeatIds, action.seatId];

      if (selectedSeatIds.length > MAX_SEATS) {
        return state;
      }
      return { ...state, selectedSeatIds, error: null };
    }

    case "reservationStarted": {
      if (state.status !== "selecting" || state.selectedSeatIds.length === 0)
        return state;
      return { status: "reserving", selectedSeatIds: state.selectedSeatIds };
    }

    case "reservationSucceeded": {
      if (state.status !== "reserving") return state;
      const expiresAt = action.now + action.expiresInSeconds * 1000;
      return { status: "held", seatIds: action.seatIds, expiresAt };
    }

    case "reservationConflicted": {
      if (state.status !== "reserving") return state;
      const unavailableSeatIds = new Set(action.unavailableSeatIds);
      const selectedSeatIds = state.selectedSeatIds.filter(
        (id) => !unavailableSeatIds.has(id),
      );
      return {
        status: "selecting",
        selectedSeatIds,
        error: "Niektóre miejsca zostały już zarezerwowane.",
      };
    }

    case "reservationFailed": {
      if (state.status !== "reserving") return state;
      return {
        status: "selecting",
        selectedSeatIds: state.selectedSeatIds,
        error: action.message,
      };
    }

    case "reservationExpired": {
      if (state.status !== "held") return state;
      return { status: "expired", seatIds: state.seatIds };
    }

    case "reset": {
      return initialReservationState;
    }
    case "purchaseSucceeded": {
      if (state.status !== "held") return state;
      return { status: "purchased", purchase: action.purchase };
    }

    default:
      return state;
  }
};
