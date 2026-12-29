CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  venue TEXT NOT NULL
);

INSERT INTO events (id, name, venue) VALUES
  (1, 'Kwartet smyczkowy', 'Filharmonia Łódzka'),
  (2, 'Stand-up wieczorem', 'Klub Wytwórnia'),
  (3, 'Koncert noworoczny', 'Spodek, Katowice');
