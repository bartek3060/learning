CREATE TABLE seats (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  reserved_by TEXT,
  reserved_until TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE reservations (
  id SERIAL PRIMARY KEY,
  seat_id INTEGER NOT NULL REFERENCES seats (id),
  user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX reservations_seat_id_key ON reservations (seat_id);

INSERT INTO seats (label) VALUES ('A1');
