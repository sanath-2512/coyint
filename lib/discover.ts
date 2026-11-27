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

interface UserRow {
  id: number;
  name: string;
  age: number;
  bio: string;
  location: string;
  photo_url: string;
  interests: string;
}

function toPublic(row: UserRow): PublicProfile {
  return {
    id: row.id,
    name: row.name,
    age: row.age,
    bio: row.bio,
    location: row.location,
    photoUrl: row.photo_url,
    interests: JSON.parse(row.interests) as string[],
  };
}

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
export function getFeed(db: DB, viewerId: number, limit?: number): PublicProfile[] {
  const rows = db
    .prepare(
      `SELECT u.* FROM users u
       WHERE u.id <> @viewerId
         AND NOT EXISTS (
           SELECT 1 FROM swipes s WHERE s.swiper_id = @viewerId AND s.target_id = u.id
         )`
    )
    .all({ viewerId }) as UserRow[];

  const feed = rows
    .sort((a, b) => feedRank(viewerId, a.id) - feedRank(viewerId, b.id) || a.id - b.id)
    .map(toPublic);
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
 * already liked the viewer. Runs in one transaction so a swipe and its match
 * are saved together or not at all.
 *
 * Privacy: a pass always returns { matched: false } whatever the other person
 * did, and a second swipe on the same person is refused. Without that refusal
 * someone could pass, then call the API again with a like, and learn from the
 * answer whether that person had liked them.
 */
export function recordSwipe(
  db: DB,
  viewerId: number,
  targetId: number,
  action: SwipeAction
): SwipeResult {
  return db.transaction((): SwipeResult => {
    if (targetId === viewerId) {
      throw new DiscoverError("You can't swipe on yourself", 400, "self_swipe");
    }
    const target = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId) as
      | UserRow
      | undefined;
    if (!target) throw new DiscoverError("Profile not found", 404, "not_found");

    const inserted = db
      .prepare(
        "INSERT OR IGNORE INTO swipes (swiper_id, target_id, action) VALUES (?, ?, ?)"
      )
      .run(viewerId, targetId, action);
    if (inserted.changes === 0) {
      throw new DiscoverError("You already swiped on this profile", 409, "already_swiped");
    }

    if (action === "pass") return { matched: false };

    const theyLikedMe = db
      .prepare(
        "SELECT 1 FROM swipes WHERE swiper_id = ? AND target_id = ? AND action = 'like'"
      )
      .get(targetId, viewerId);
    if (!theyLikedMe) return { matched: false };

    const [a, b] = viewerId < targetId ? [viewerId, targetId] : [targetId, viewerId];
    db.prepare("INSERT OR IGNORE INTO matches (user_a, user_b) VALUES (?, ?)").run(a, b);
    const { created_at } = db
      .prepare("SELECT created_at FROM matches WHERE user_a = ? AND user_b = ?")
      .get(a, b) as { created_at: string };

    return { matched: true, match: { profile: toPublic(target), matchedAt: created_at } };
  })();
}

/** Mutual matches only, newest first. */
export function getMatches(db: DB, viewerId: number): Match[] {
  const rows = db
    .prepare(
      `SELECT u.*, m.created_at AS matched_at
       FROM matches m
       JOIN users u ON u.id = CASE WHEN m.user_a = @viewerId THEN m.user_b ELSE m.user_a END
       WHERE m.user_a = @viewerId OR m.user_b = @viewerId
       ORDER BY m.created_at DESC, m.rowid DESC`
    )
    .all({ viewerId }) as (UserRow & { matched_at: string })[];
  return rows.map((r) => ({ profile: toPublic(r), matchedAt: r.matched_at }));
}

/**
 * Demo helper: clears the viewer's own swipes and matches so the deck can be
 * replayed. Other users' likes are kept, so matches can happen again.
 */
export function resetViewer(db: DB, viewerId: number): void {
  db.transaction(() => {
    db.prepare("DELETE FROM matches WHERE user_a = ? OR user_b = ?").run(viewerId, viewerId);
    db.prepare("DELETE FROM swipes WHERE swiper_id = ?").run(viewerId);
  })();
}
