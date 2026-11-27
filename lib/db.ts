import { createClient, type Client, type InStatement } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { CURRENT_USER, SEED_PROFILES, avatarUrl } from "./seed-data";

/**
 * SQLite through libSQL. Locally this is a plain SQLite file; in production it
 * can point at a hosted Turso database, which keeps data across serverless
 * instances (a file on Vercel's /tmp does not).
 */
export type DB = Client;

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

-- Chat between mutual matches (bonus feature).
CREATE TABLE IF NOT EXISTS messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id    INTEGER NOT NULL REFERENCES users(id),
  recipient_id INTEGER NOT NULL REFERENCES users(id),
  body         TEXT    NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, recipient_id, id);
CREATE INDEX IF NOT EXISTS idx_swipes_target ON swipes(target_id, swiper_id);
CREATE INDEX IF NOT EXISTS idx_matches_b ON matches(user_b);
`;

const USER_INSERT = `INSERT OR IGNORE INTO users (id, name, age, bio, location, photo_url, interests)
                     VALUES (?, ?, ?, ?, ?, ?, ?)`;

/** Creates the schema and loads the mock profiles if the database is empty. */
export async function migrateAndSeed(db: DB): Promise<void> {
  await db.executeMultiple(SCHEMA);

  // Earlier versions pointed at remote placeholder photos; switch them to the bundled avatars.
  await db.execute(
    "UPDATE users SET photo_url = '/avatars/' || id || '.svg' WHERE photo_url LIKE 'http%'"
  );

  const { rows } = await db.execute("SELECT COUNT(*) AS n FROM users");
  if (Number(rows[0].n) > 0) return;

  // INSERT OR IGNORE keeps this safe if two server instances seed at once.
  const statements: InStatement[] = [
    {
      sql: USER_INSERT,
      args: [
        CURRENT_USER_ID,
        CURRENT_USER.name,
        CURRENT_USER.age,
        CURRENT_USER.bio,
        CURRENT_USER.location,
        CURRENT_USER.photo_url,
        JSON.stringify(CURRENT_USER.interests),
      ],
    },
  ];
  SEED_PROFILES.forEach((p, i) => {
    const id = i + 2;
    statements.push({
      sql: USER_INSERT,
      args: [id, p.name, p.age, p.bio, p.location, avatarUrl(id), JSON.stringify(p.interests)],
    });
    if (p.swipedMe) {
      statements.push({
        sql: "INSERT OR IGNORE INTO swipes (swiper_id, target_id, action) VALUES (?, ?, ?)",
        args: [id, CURRENT_USER_ID, p.swipedMe],
      });
    }
  });
  await db.batch(statements, "write");
}

/** Opens a database by URL (`file:...` for local SQLite, `libsql://...` for Turso). */
export async function openDb(url: string, authToken?: string): Promise<DB> {
  if (url.startsWith("file:")) {
    fs.mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
  }
  const db = createClient({ url, authToken });
  await migrateAndSeed(db);
  return db;
}

function resolveUrl(): string {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  if (process.env.COY_DB_PATH) return `file:${path.resolve(process.env.COY_DB_PATH)}`;
  if (process.env.VERCEL) {
    // Vercel's filesystem is read-only apart from /tmp, which is not shared
    // between instances. Works for a quick look; set TURSO_DATABASE_URL to keep data.
    console.warn("TURSO_DATABASE_URL is not set: swipes are stored in /tmp and will not persist.");
    return "file:/tmp/coy.db";
  }
  return `file:${path.join(process.cwd(), "data", "coy.db")}`;
}

// One connection per server instance, reused across requests and hot reloads.
const globalForDb = globalThis as unknown as { __coyDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  if (!globalForDb.__coyDb) {
    globalForDb.__coyDb = openDb(resolveUrl(), process.env.TURSO_AUTH_TOKEN).catch((err) => {
      globalForDb.__coyDb = undefined; // let the next request retry
      throw err;
    });
  }
  return globalForDb.__coyDb;
}
