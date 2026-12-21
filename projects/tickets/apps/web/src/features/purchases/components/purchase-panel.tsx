import { useId, useState } from "react";
import { formatPrice, formatTickets } from "../../../lib/format";
import type { EventDto } from "../../events/api/get-events";
import { useCreatePurchase, type PurchaseDto } from "../api/create-purchase";
import { getPurchaseError } from "../api/purchase-error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface PurchasePanelProps {
  event: EventDto;
  seatIds: string[];
  onCancel: () => void;
  onPurchased: (purchase: PurchaseDto) => void;
  onStartOver: () => void;
}

export function PurchasePanel({
  event,
  seatIds,
  onCancel,
  onPurchased,
  onStartOver,
}: PurchasePanelProps) {
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const emailId = useId();
  const [email, setEmail] = useState("");
  const purchase = useCreatePurchase();
  const isEmailValid = EMAIL_PATTERN.test(email);

  const quantity = seatIds.length;
  const totalCents = event.priceCents * quantity;
  const error = purchase.isError ? getPurchaseError(purchase.error) : null;

  const pay = (key: string = idempotencyKey) => {
    purchase.mutate(
      { eventId: event.id, seatIds, email, idempotencyKey: key },
      { onSuccess: onPurchased },
    );
  };

  const changeEmail = (next: string) => {
    setEmail(next);
    if (purchase.isError) {
      setIdempotencyKey(crypto.randomUUID());
      purchase.reset();
    }
  };

  const retry = () => {
    if (error?.retryWithNewKey) {
      const newKey = crypto.randomUUID();
      setIdempotencyKey(newKey);
      pay(newKey);
      return;
    }
    pay();
  };

  return (
    <div
      className="mt-4 border-t border-ink/10 pt-4"
      data-idempotency-key={idempotencyKey}
    >
      <label htmlFor={emailId} className="block font-semibold">
        E-mail do wysyłki biletu
      </label>
      <input
        id={emailId}
        type="email"
        autoComplete="email"
        required
        value={email}
        disabled={purchase.isPending}
        onChange={(e) => changeEmail(e.target.value)}
        className="mt-1 w-full max-w-sm rounded-md border border-ink/30 bg-white px-3 py-2 disabled:opacity-60"
      />

      <p className="mt-3 text-muted">
        {formatTickets(quantity)}, razem{" "}
        <span className="font-semibold text-ink">
          {formatPrice(totalCents)}
        </span>
      </p>

      <div aria-live="polite">
        {error && <p className="mt-3 text-stamp">{error.message}</p>}
      </div>

      {error?.reservationLost ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={onStartOver}
            className="rounded-md bg-ink px-4 py-2 font-semibold text-white"
          >
            Wybierz miejsca ponownie
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {error?.canRetry !== false && (
            <button
              disabled={purchase.isPending || !isEmailValid}
              type="button"
              onClick={error ? retry : () => pay()}
              className="rounded-md bg-ink px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {purchase.isPending
                ? "Płacę…"
                : error
                  ? "Spróbuj ponownie"
                  : `Zapłać ${formatPrice(totalCents)}`}
            </button>
          )}
          <button
            disabled={purchase.isPending}
            type="button"
            onClick={onCancel}
            className="text-muted underline underline-offset-4 disabled:opacity-40"
          >
            Anuluj
          </button>
        </div>
      )}
    </div>
  );
}
