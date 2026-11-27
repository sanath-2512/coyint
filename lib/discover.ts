import type { DB } from "./db";

export type SwipeAction = "like" | "pass";

/**
 * The only shape of another user that ever leaves the server.
 * It deliberately has no field that says whether they liked the viewer.
 */
export interface PublicProfile {
  id: number;
  name: string;
  age: number;
  bio: string;
  location: string;
  photoUrl: string;
  interests: string[];
}

export interface Match {
  profile: PublicProfile;
  matchedAt: string;
  /** Latest chat message with this match, if any (bonus chat feature). */
  lastMessage?: { body: string; fromMe: boolean; sentAt: string } | null;
}

export interface SwipeResult {
  matched: boolean;
  match?: Match;
}

export class DiscoverError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409,
    readonly code: string
  ) {
    super(message);
    this.name = "DiscoverError";
  }
}

export interface UserRow {
  id: number;
  name: string;
  age: number;
  bio: string;
  location: string;
  photo_url: string;
  interests: string;
}

export function toPublic(row: UserRow): PublicProfile {
  return {
    id: Number(row.id),
    name: String(row.name),
    age: Number(row.age),
    bio: String(row.bio),
    location: String(row.location),
    photoUrl: String(row.photo_url),
    interests: JSON.parse(String(row.interests)) as string[],
  };
}

export const asRows = <T>(rows: unknown[]) => rows as unknown as T[];

/**
 * A stable per-viewer order (FNV-1a hash of viewer and profile id).
 * It is the same on every reload and has nothing to do with who liked whom,
 * so the position of a card in the feed can't hint that they liked you.
 */
function feedRank(viewerId: number, profileId: number): number {
  let h = 0x811c9dc5;
  for (const ch of `${viewerId}:${profileId}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Profiles the viewer has not swiped on yet, never including themselves. */
export async function getFeed(db: DB, viewerId: number, limit?: number): Promise<PublicProfile[]> {
  const { rows } = await db.execute({
    sql: `SELECT u.* FROM users u
          WHERE u.id <> ?1
            AND NOT EXISTS (
              SELECT 1 FROM swipes s WHERE s.swiper_id = ?1 AND s.target_id = u.id
            )`,
    args: [viewerId],
  });

  const feed = asRows<UserRow>(rows)
    .map(toPublic)
    .sort((a, b) => feedRank(viewerId, a.id) - feedRank(viewerId, b.id) || a.id - b.id);
  return limit === undefined ? feed : feed.slice(0, limit);
}

export function parseSwipeInput(body: unknown): { targetId: number; action: SwipeAction } {
  if (typeof body !== "object" || body === null) {
    throw new DiscoverError("Body must be a JSON object", 400, "invalid_body");
  }
  const { targetId, action } = body as Record<string, unknown>;
  if (typeof targetId !== "number" || !Number.isInteger(targetId) || targetId <= 0) {
    throw new DiscoverError("targetId must be a positive integer", 400, "invalid_target");
  }
  if (action !== "like" && action !== "pass") {
    throw new DiscoverError('action must be "like" or "pass"', 400, "invalid_action");
  }
  return { targetId, action };
}

/**
 * Records a swipe and, for a like, creates the match if the other person
 * already liked the viewer.
 *
 * Everything runs as one atomic batch with no round trips in between, so a
 * swipe and its match are saved together or not at all, and two requests at
 * the same moment (a double tap) can't both be counted.
 *
 * Privacy: a pass always returns { matched: false } whatever the other person
 * did, and a second swipe on the same person is refused. Without that refusal
 * someone could pass, then call the API again with a like, and learn from the
 * answer whether that person had liked them.
 */
export async function recordSwipe(
  db: DB,
  viewerId: number,
  targetId: number,
  action: SwipeAction
): Promise<SwipeResult> {
  if (targetId === viewerId) {
    throw new DiscoverError("You can't swipe on yourself", 400, "self_swipe");
  }
  const [a, b] = viewerId < targetId ? [viewerId, targetId] : [targetId, viewerId];

  const [target, inserted, , match] = await db.batch(
    [
      { sql: "SELECT * FROM users WHERE id = ?", args: [targetId] },
      {
        sql: `INSERT OR IGNORE INTO swipes (swiper_id, target_id, action)
              SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?2)`,
        args: [viewerId, targetId, action],
      },
      {
        // Only when both likes exist. Re-running it is harmless (OR IGNORE).
        sql: `INSERT OR IGNORE INTO matches (user_a, user_b)
              SELECT ?3, ?4
              WHERE EXISTS (SELECT 1 FROM swipes WHERE swiper_id = ?1 AND target_id = ?2 AND action = 'like')
                AND EXISTS (SELECT 1 FROM swipes WHERE swiper_id = ?2 AND target_id = ?1 AND action = 'like')`,
        args: [viewerId, targetId, a, b],
      },
      {
        sql: "SELECT created_at FROM matches WHERE user_a = ? AND user_b = ?",
        args: [a, b],
      },
    ],
    "write"
  );

  const targetRow = asRows<UserRow>(target.rows)[0];
  if (!targetRow) throw new DiscoverError("Profile not found", 404, "not_found");
  if (inserted.rowsAffected === 0) {
    throw new DiscoverError("You already swiped on this profile", 409, "already_swiped");
  }
  if (action === "pass" || match.rows.length === 0) return { matched: false };

  return {
    matched: true,
    match: { profile: toPublic(targetRow), matchedAt: String(match.rows[0].created_at) },
  };
}

/** Mutual matches only, newest first. */
export async function getMatches(db: DB, viewerId: number): Promise<Match[]> {
  const { rows } = await db.execute({
    sql: `SELECT u.*, m.created_at AS matched_at,
                 lm.body AS last_body, lm.sender_id AS last_sender, lm.created_at AS last_at
          FROM matches m
          JOIN users u ON u.id = CASE WHEN m.user_a = ?1 THEN m.user_b ELSE m.user_a END
          LEFT JOIN messages lm ON lm.id = (
            SELECT id FROM messages
            WHERE (sender_id = ?1 AND recipient_id = u.id) OR (sender_id = u.id AND recipient_id = ?1)
            ORDER BY id DESC LIMIT 1
          )
          WHERE m.user_a = ?1 OR m.user_b = ?1
          ORDER BY m.created_at DESC, m.rowid DESC`,
    args: [viewerId],
  });
  type Row = UserRow & {
    matched_at: string;
    last_body: string | null;
    last_sender: number | null;
    last_at: string | null;
  };
  return asRows<Row>(rows).map((r) => ({
    profile: toPublic(r),
    matchedAt: String(r.matched_at),
    lastMessage:
      r.last_body === null
        ? null
        : { body: String(r.last_body), fromMe: Number(r.last_sender) === viewerId, sentAt: String(r.last_at) },
  }));
}

/**
 * Demo helper: clears the viewer's own swipes, matches and messages so the deck can be
 * replayed. Other users' likes are kept, so matches can happen again.
 */
export async function resetViewer(db: DB, viewerId: number): Promise<void> {
  await db.batch(
    [
      { sql: "DELETE FROM messages WHERE sender_id = ?1 OR recipient_id = ?1", args: [viewerId] },
      { sql: "DELETE FROM matches WHERE user_a = ?1 OR user_b = ?1", args: [viewerId] },
      { sql: "DELETE FROM swipes WHERE swiper_id = ?", args: [viewerId] },
    ],
    "write"
  );
}
