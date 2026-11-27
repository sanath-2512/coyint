import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CURRENT_USER_ID as ME, openDb, type DB } from "../lib/db";
import { DiscoverError, getMatches, recordSwipe, resetViewer } from "../lib/discover";
import { getConversation, parseMessageInput, sendMessage } from "../lib/chat";
import { SEED_PROFILES } from "../lib/seed-data";

const LIKED_ME = SEED_PROFILES.flatMap((p, i) => (p.swipedMe === "like" ? [i + 2] : []));
const NEUTRAL = SEED_PROFILES.flatMap((p, i) => (p.swipedMe === undefined ? [i + 2] : []));

async function expectError(fn: () => unknown, status: number, code: string) {
  try {
    await fn();
  } catch (err) {
    expect(err).toBeInstanceOf(DiscoverError);
    expect((err as DiscoverError).status).toBe(status);
    expect((err as DiscoverError).code).toBe(code);
    return;
  }
  throw new Error("expected a DiscoverError");
}

let db: DB;
beforeEach(async () => {
  db = await openDb(`file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-chat-")), "c.db")}`);
});
afterEach(() => db.close());

describe("chat between matches", () => {
  it("lets you message a match, and the mock profile replies", async () => {
    const them = LIKED_ME[0];
    await recordSwipe(db, ME, them, "like");

    const { message, reply } = await sendMessage(db, ME, them, "Hey you!");
    expect(message).toMatchObject({ fromMe: true, body: "Hey you!" });
    expect(reply?.fromMe).toBe(false);
    expect(reply?.body).toBeTruthy();

    const convo = await getConversation(db, ME, them);
    expect(convo.profile.id).toBe(them);
    expect(convo.messages.map((m) => [m.fromMe, m.body])).toEqual([
      [true, "Hey you!"],
      [false, reply!.body],
    ]);
  });

  it("varies the canned replies as the chat goes on", async () => {
    const them = LIKED_ME[0];
    await recordSwipe(db, ME, them, "like");
    const a = await sendMessage(db, ME, them, "one");
    const b = await sendMessage(db, ME, them, "two");
    expect(a.reply!.body).not.toBe(b.reply!.body);
  });

  it("shows the latest message on the matches list", async () => {
    const them = LIKED_ME[0];
    await recordSwipe(db, ME, them, "like");
    expect((await getMatches(db, ME))[0].lastMessage).toBeNull();
    const { reply } = await sendMessage(db, ME, them, "hi");
    expect((await getMatches(db, ME))[0].lastMessage).toMatchObject({ fromMe: false, body: reply!.body });
  });

  it("keeps conversations separate per match", async () => {
    await recordSwipe(db, ME, LIKED_ME[0], "like");
    await recordSwipe(db, ME, LIKED_ME[1], "like");
    await sendMessage(db, ME, LIKED_ME[0], "for the first");
    const second = await getConversation(db, ME, LIKED_ME[1]);
    expect(second.messages).toEqual([]);
  });
});

describe("privacy: only mutual matches can chat", () => {
  it("refuses someone who liked you but you haven't liked back", async () => {
    await expectError(() => sendMessage(db, ME, LIKED_ME[0], "hi"), 404, "not_matched");
    await expectError(() => getConversation(db, ME, LIKED_ME[0]), 404, "not_matched");
  });

  it("refuses someone you liked who hasn't liked you", async () => {
    await recordSwipe(db, ME, NEUTRAL[0], "like");
    await expectError(() => sendMessage(db, ME, NEUTRAL[0], "hi"), 404, "not_matched");
  });

  it("answers the same for a stranger, a liker, a missing user and yourself", async () => {
    for (const id of [NEUTRAL[0], LIKED_ME[0], 9999, ME]) {
      await expectError(() => getConversation(db, ME, id), 404, "not_matched");
      await expectError(() => sendMessage(db, ME, id, "hi"), 404, "not_matched");
    }
  });

  it("stores nothing when a message is refused", async () => {
    await expectError(() => sendMessage(db, ME, LIKED_ME[0], "sneaky"), 404, "not_matched");
    const { rows } = await db.execute("SELECT COUNT(*) AS n FROM messages");
    expect(Number(rows[0].n)).toBe(0);
  });

  it("reset clears your messages along with your matches", async () => {
    await recordSwipe(db, ME, LIKED_ME[0], "like");
    await sendMessage(db, ME, LIKED_ME[0], "hi");
    await resetViewer(db, ME);
    const { rows } = await db.execute("SELECT COUNT(*) AS n FROM messages");
    expect(Number(rows[0].n)).toBe(0);
  });
});

describe("parseMessageInput", () => {
  it("trims the text", () => {
    expect(parseMessageInput({ body: "  hey  " })).toBe("hey");
  });

  it.each([
    [null, "invalid_body"],
    [{}, "invalid_body"],
    [{ body: 5 }, "invalid_body"],
    [{ body: "   " }, "empty_message"],
    [{ body: "x".repeat(1001) }, "message_too_long"],
  ])("rejects %j", async (body, code) => {
    await expectError(() => parseMessageInput(body), 400, code);
  });
});
