import { useEffect, useState } from "react";

interface ReservationCountdownProps {
  expiresAt: number;
  onExpire: () => void;
}

const formatRemaining = (ms: number): string => {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
};

export function ReservationCountdown({
  expiresAt,
  onExpire,
}: ReservationCountdownProps) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, expiresAt - now);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (remaining === 0) {
      onExpire();
    }
  }, [remaining, onExpire]);

  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span>Miejsca są Twoje jeszcze przez</span>
      <time
        dateTime={`PT${Math.ceil(remaining / 1000)}S`}
        className="font-display text-2xl font-semibold tabular-nums"
      >
        {formatRemaining(remaining)}
      </time>
    </p>
  );
}
