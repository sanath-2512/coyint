import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { CURRENT_USER, SEED_PROFILES, avatarUrl } from "./seed-data";

export type DB = Database.Database;

/** There is no auth in this demo: user 1 is always the logged-in user. */
export const CURRENT_USER_ID = 1;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL,
  age        INTEGER NOT NULL,
  bio        TEXT    NOT NULL,
  location   TEXT    NOT NULL,
  photo_url  TEXT    NOT NULL,
  interests  TEXT    NOT NULL -- JSON array of strings
);

-- One row per (swiper, target). The primary key makes a second swipe on the
-- same person impossible, which is what stops a profile from coming back.
CREATE TABLE IF NOT EXISTS swipes (
  swiper_id  INTEGER NOT NULL REFERENCES users(id),
  target_id  INTEGER NOT NULL REFERENCES users(id),
  action     TEXT    NOT NULL CHECK (action IN ('like', 'pass')),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (swiper_id, target_id),
  CHECK (swiper_id <> target_id)
);

-- A match is stored once per pair, with the smaller id first.
CREATE TABLE IF NOT EXISTS matches (
  user_a     INTEGER NOT NULL REFERENCES users(id),
  user_b     INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);

CREATE INDEX IF NOT EXISTS idx_swipes_target ON swipes(target_id, swiper_id);
CREATE INDEX IF NOT EXISTS idx_matches_b ON matches(user_b);
`;

/** Creates the schema and loads the mock profiles if the database is empty. */
export function migrateAndSeed(db: DB): void {
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);

  // Earlier versions pointed at remote placeholder photos; switch them to the bundled avatars.
  db.prepare(
    "UPDATE users SET photo_url = '/avatars/' || id || '.svg' WHERE photo_url LIKE 'http%'"
  ).run();

  const { n } = db.prepare("SELECT COUNT(*) AS n FROM users").get() as { n: number };
  if (n > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (id, name, age, bio, location, photo_url, interests)
     VALUES (@id, @name, @age, @bio, @location, @photo_url, @interests)`
  );
  const insertSwipe = db.prepare(
    "INSERT INTO swipes (swiper_id, target_id, action) VALUES (?, ?, ?)"
  );

  db.transaction(() => {
    insertUser.run({
      id: CURRENT_USER_ID,
      ...CURRENT_USER,
      interests: JSON.stringify(CURRENT_USER.interests),
    });
    SEED_PROFILES.forEach((p, i) => {
      const id = i + 2;
      insertUser.run({
        id,
        name: p.name,
        age: p.age,
        bio: p.bio,
        location: p.location,
        photo_url: avatarUrl(id),
        interests: JSON.stringify(p.interests),
      });
      if (p.swipedMe) insertSwipe.run(id, CURRENT_USER_ID, p.swipedMe);
    });
  })();
}

export function openDb(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  if (file !== ":memory:") db.pragma("journal_mode = WAL");
  migrateAndSeed(db);
  return db;
}

// Reuse one connection across hot reloads in development.
const globalForDb = globalThis as unknown as { __coyDb?: DB };

export function getDb(): DB {
  if (!globalForDb.__coyDb) {
    const file =
      process.env.COY_DB_PATH ??
      // Vercel's filesystem is read-only apart from /tmp.
      (process.env.VERCEL ? "/tmp/coy.db" : path.join(process.cwd(), "data", "coy.db"));
    globalForDb.__coyDb = openDb(file);
  }
  return globalForDb.__coyDb;
}
