import type { DB } from "./db";
import { DiscoverError, asRows, toPublic, type PublicProfile, type UserRow } from "./discover";

export interface ChatMessage {
  id: number;
  fromMe: boolean;
  body: string;
  sentAt: string;
}

export interface Conversation {
  profile: PublicProfile;
  messages: ChatMessage[];
}

export const MAX_MESSAGE_LENGTH = 1000;

// Every way of not being a mutual match gets the same answer, so the chat API
// can't be used to learn whether someone liked you (or even exists).
const notMatched = () =>
  new DiscoverError("You can only message your matches", 404, "not_matched");

const MATCHED = `EXISTS (SELECT 1 FROM matches WHERE user_a = MIN(?1, ?2) AND user_b = MAX(?1, ?2))`;

export function parseMessageInput(body: unknown): string {
  const text = (body as { body?: unknown } | null)?.body;
  if (typeof text !== "string") {
    throw new DiscoverError("body must be a string", 400, "invalid_body");
  }
  const trimmed = text.trim();
  if (trimmed.length === 0) throw new DiscoverError("Message can't be empty", 400, "empty_message");
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    throw new DiscoverError(`Message is over ${MAX_MESSAGE_LENGTH} characters`, 400, "message_too_long");
  }
  return trimmed;
}

/**
 * Mock profiles have no one behind them, so they answer with a canned line to
 * make the demo feel alive. Picked by how many messages they have sent so far.
 */
export function cannedReply(profile: PublicProfile, theirMessageCount: number): string {
  const interest = profile.interests[0]?.toLowerCase() ?? "life";
  const lines = [
    "Hiii! Okay I was really hoping you'd like me back 🙈",
    `So I see you're into ${interest} too? Tell me everything.`,
    "Haha that's honestly so cute.",
    `Also, ${profile.location} or yours? We should grab chai sometime ☕`,
    "I'm a bit busy right now, but I'll text you properly tonight 😊",
  ];
  return lines[Math.min(theirMessageCount, lines.length - 1)];
}

function toMessage(r: Record<string, unknown>, viewerId: number): ChatMessage {
  return {
    id: Number(r.id),
    fromMe: Number(r.sender_id) === viewerId,
    body: String(r.body),
    sentAt: String(r.created_at),
  };
}

/** The conversation with a mutual match, oldest message first. */
export async function getConversation(db: DB, viewerId: number, otherId: number): Promise<Conversation> {
  const [user, msgs] = await db.batch(
    [
      { sql: `SELECT * FROM users WHERE id = ?2 AND ${MATCHED}`, args: [viewerId, otherId] },
      {
        sql: `SELECT id, sender_id, body, created_at FROM messages
              WHERE (sender_id = ?1 AND recipient_id = ?2) OR (sender_id = ?2 AND recipient_id = ?1)
              ORDER BY id`,
        args: [viewerId, otherId],
      },
    ],
    "read"
  );
  const row = asRows<UserRow>(user.rows)[0];
  if (!row || otherId === viewerId) throw notMatched();
  return {
    profile: toPublic(row),
    messages: msgs.rows.map((r) => toMessage(r as unknown as Record<string, unknown>, viewerId)),
  };
}

/**
 * Sends a message to a mutual match. The match check is part of each insert,
 * so there's no gap where an unmatched pair could slip a message in.
 * Mock profiles reply straight away with a canned line.
 */
export async function sendMessage(
  db: DB,
  viewerId: number,
  otherId: number,
  text: string
): Promise<{ message: ChatMessage; reply: ChatMessage | null }> {
  if (otherId === viewerId) throw notMatched();

  const [other, theirCount] = await db.batch(
    [
      { sql: "SELECT * FROM users WHERE id = ?", args: [otherId] },
      {
        sql: "SELECT COUNT(*) AS n FROM messages WHERE sender_id = ? AND recipient_id = ?",
        args: [otherId, viewerId],
      },
    ],
    "read"
  );
  const otherRow = asRows<UserRow>(other.rows)[0];
  if (!otherRow) throw notMatched();

  // Every other user in this demo is a mock profile, so they always answer.
  const replyText = cannedReply(toPublic(otherRow), Number(theirCount.rows[0].n));
  // MATCHED is symmetric in ?1/?2, so it checks the same pair for both directions.
  const insert = `INSERT INTO messages (sender_id, recipient_id, body)
                  SELECT ?1, ?2, ?3 WHERE ${MATCHED}
                  RETURNING id, sender_id, body, created_at`;
  const [mine, theirs] = await db.batch(
    [
      { sql: insert, args: [viewerId, otherId, text] },
      { sql: insert, args: [otherId, viewerId, replyText] },
    ],
    "write"
  );
  if (mine.rows.length === 0) throw notMatched();

  const toMsg = (r: unknown) => toMessage(r as Record<string, unknown>, viewerId);
  return { message: toMsg(mine.rows[0]), reply: theirs.rows[0] ? toMsg(theirs.rows[0]) : null };
}
