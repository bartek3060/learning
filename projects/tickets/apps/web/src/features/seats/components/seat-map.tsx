import type { SeatDto } from "../api/get-seats";

interface SeatMapProps {
  seats: SeatDto[];
  selectedSeatIds: readonly string[];
  disabled?: boolean;
  onToggle: (seatId: string) => void;
}

const groupByRow = (seats: SeatDto[]): Map<string, SeatDto[]> =>
  seats.reduce((rows, seat) => {
    const row = rows.get(seat.row);
    if (row) {
      row.push(seat);
    } else {
      rows.set(seat.row, [seat]);
    }
    return rows;
  }, new Map<string, SeatDto[]>());

const seatClasses = {
  selected: "border-ink bg-ticket font-semibold",
  available:
    "border-ink/30 bg-white enabled:hover:border-ink enabled:hover:bg-ticket/40",
  taken: "border-transparent bg-ink/10 text-ink/35 line-through",
} as const;

const seatLabels = {
  selected: "wybrane",
  available: "wolne",
  taken: "zajęte",
} as const;

export function SeatMap({
  seats,
  selectedSeatIds,
  disabled = false,
  onToggle,
}: SeatMapProps) {
  const selected = new Set(selectedSeatIds);
  const rows = [...groupByRow(seats)];

  return (
    <div>
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto w-max">
          <div className="mx-auto mb-5 w-3/4 rounded-b-[50%] border-b-4 border-ink/60 pb-1 text-center font-display text-sm text-muted">
            Scena
          </div>

          <div
            role="group"
            aria-label="Mapa sali"
            className="flex flex-col gap-1.5"
          >
            {rows.map(([row, rowSeats]) => (
              <div
                key={row}
                role="group"
                aria-label={`Rząd ${row}`}
                className="flex items-center gap-1.5"
              >
                <span
                  aria-hidden="true"
                  className="w-5 font-display text-sm text-muted"
                >
                  {row}
                </span>
                {rowSeats.map((seat) => {
                  const state = selected.has(seat.id)
                    ? "selected"
                    : seat.status === "available"
                      ? "available"
                      : "taken";
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      aria-pressed={state === "selected"}
                      aria-label={`Rząd ${seat.row}, miejsce ${seat.number}, ${seatLabels[state]}`}
                      disabled={disabled || state === "taken"}
                      onClick={() => onToggle(seat.id)}
                      className={`size-7 rounded-sm border font-display text-xs tabular-nums transition-colors disabled:cursor-not-allowed ${seatClasses[state]}`}
                    >
                      {seat.number}
                    </button>
                  );
                })}
                <span
                  aria-hidden="true"
                  className="w-5 text-right font-display text-sm text-muted"
                >
                  {row}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3.5 rounded-sm border border-ink/30 bg-white"
          />
          Wolne
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-3.5 rounded-sm border border-ink bg-ticket"
          />
          Twoje
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-3.5 rounded-sm bg-ink/10" />
          Zajęte
        </li>
      </ul>
    </div>
  );
}
