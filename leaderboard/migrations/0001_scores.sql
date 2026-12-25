CREATE TABLE scores (
  date TEXT NOT NULL,
  player TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  scored_at INTEGER NOT NULL,
  PRIMARY KEY (date, player)
) WITHOUT ROWID;

CREATE INDEX scores_rank ON scores (date, score DESC, scored_at, player);
