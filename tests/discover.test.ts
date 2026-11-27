import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CURRENT_USER_ID, openDb, type DB } from "../lib/db";
import {
  DiscoverError,
  getFeed,
  getMatches,
  parseSwipeInput,
  recordSwipe,
  resetViewer,
} from "../lib/discover";
import { SEED_PROFILES } from "../lib/seed-data";

const ME = CURRENT_USER_ID;

// Seeded profile ids start at 2, in SEED_PROFILES order.
const idsWhere = (pred: (p: (typeof SEED_PROFILES)[number]) => boolean) =>
  SEED_PROFILES.flatMap((p, i) => (pred(p) ? [i + 2] : []));
const LIKED_ME = idsWhere((p) => p.swipedMe === "like");
const PASSED_ME = idsWhere((p) => p.swipedMe === "pass");
const NEUTRAL = idsWhere((p) => p.swipedMe === undefined);

function expectDiscoverError(fn: () => unknown, status: number, code: string) {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(DiscoverError);
    expect((err as DiscoverError).status).toBe(status);
    expect((err as DiscoverError).code).toBe(code);
    return;
  }
  throw new Error("expected a DiscoverError");
}

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
});
afterEach(() => db.close());

describe("seed data", () => {
  it("has at least 30 complete profiles", () => {
    const feed = getFeed(db, ME);
    expect(feed.length).toBeGreaterThanOrEqual(30);
    for (const p of feed) {
      expect(p.name).toBeTruthy();
      expect(p.age).toBeGreaterThanOrEqual(18);
      expect(p.photoUrl).toMatch(/^\/avatars\/\d+\.svg$/);
      // Photos are bundled, so they load on any host without a remote image service.
      expect(fs.existsSync(path.join(process.cwd(), "public", p.photoUrl))).toBe(true);
      expect(p.bio).toBeTruthy();
      expect(p.location).toBeTruthy();
      expect(p.interests.length).toBeGreaterThan(0);
    }
  });

  it("has some profiles that already liked the user, so a demo can match", () => {
    expect(LIKED_ME.length).toBeGreaterThan(0);
    expect(PASSED_ME.length).toBeGreaterThan(0);
    expect(NEUTRAL.length).toBeGreaterThan(0);
  });

  it("seeds only once when the database is reopened", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-")), "t.db");
    openDb(file).close();
    const again = openDb(file);
    expect(getFeed(again, ME)).toHaveLength(SEED_PROFILES.length);
    again.close();
  });
});

describe("photo migration", () => {
  it("moves databases seeded with remote photos to the bundled avatars", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-")), "m.db");
    const old = openDb(file);
    old.prepare("UPDATE users SET photo_url = 'https://randomuser.me/api/portraits/men/' || id || '.jpg'").run();
    old.close();
    const fresh = openDb(file);
    for (const p of getFeed(fresh, ME)) expect(p.photoUrl).toBe(`/avatars/${p.id}.svg`);
    fresh.close();
  });
});

describe("GET /feed logic", () => {
  it("never includes the user themselves", () => {
    expect(getFeed(db, ME).map((p) => p.id)).not.toContain(ME);
  });

  it("drops a profile once it has been liked or passed", () => {
    const [a, b] = getFeed(db, ME);
    recordSwipe(db, ME, a.id, "like");
    recordSwipe(db, ME, b.id, "pass");
    const ids = getFeed(db, ME).map((p) => p.id);
    expect(ids).not.toContain(a.id);
    expect(ids).not.toContain(b.id);
    expect(ids).toHaveLength(SEED_PROFILES.length - 2);
  });

  it("is empty after swiping on everyone", () => {
    for (const p of getFeed(db, ME)) recordSwipe(db, ME, p.id, "pass");
    expect(getFeed(db, ME)).toEqual([]);
  });

  it("keeps a stable order and respects the limit", () => {
    const full = getFeed(db, ME).map((p) => p.id);
    expect(getFeed(db, ME).map((p) => p.id)).toEqual(full);
    expect(getFeed(db, ME, 5).map((p) => p.id)).toEqual(full.slice(0, 5));
  });

  it("does not put the people who liked you at the front", () => {
    const firstFew = getFeed(db, ME, LIKED_ME.length).map((p) => p.id);
    expect(new Set(firstFew)).not.toEqual(new Set(LIKED_ME));
  });
});

describe("privacy: who liked you is never revealed unless mutual", () => {
  it("feed profiles carry only public fields", () => {
    for (const p of getFeed(db, ME)) {
      expect(Object.keys(p).sort()).toEqual(
        ["age", "bio", "id", "interests", "location", "name", "photoUrl"].sort()
      );
    }
  });

  it("feed profiles look the same whether they liked you, passed you or neither", () => {
    const feed = getFeed(db, ME);
    const shape = (id: number) => Object.keys(feed.find((p) => p.id === id)!).sort();
    expect(shape(LIKED_ME[0])).toEqual(shape(PASSED_ME[0]));
    expect(shape(LIKED_ME[0])).toEqual(shape(NEUTRAL[0]));
  });

  it("a pass on someone who liked you says nothing about it", () => {
    expect(recordSwipe(db, ME, LIKED_ME[0], "pass")).toEqual({ matched: false });
    expect(recordSwipe(db, ME, NEUTRAL[0], "pass")).toEqual({ matched: false });
  });

  it("refuses a second swipe, so a pass cannot be turned into a like to probe", () => {
    recordSwipe(db, ME, LIKED_ME[0], "pass");
    expectDiscoverError(() => recordSwipe(db, ME, LIKED_ME[0], "like"), 409, "already_swiped");
    expect(getMatches(db, ME)).toEqual([]);
  });

  it("people who liked you are not in matches until you like them back", () => {
    expect(getMatches(db, ME)).toEqual([]);
  });
});

describe("POST /swipe logic", () => {
  it("liking someone who has not liked you is not a match", () => {
    expect(recordSwipe(db, ME, NEUTRAL[0], "like")).toEqual({ matched: false });
    expect(recordSwipe(db, ME, PASSED_ME[0], "like")).toEqual({ matched: false });
    expect(getMatches(db, ME)).toEqual([]);
  });

  it("liking someone who liked you is a match and returns their profile", () => {
    const result = recordSwipe(db, ME, LIKED_ME[0], "like");
    expect(result.matched).toBe(true);
    expect(result.match?.profile.id).toBe(LIKED_ME[0]);
    expect(result.match?.matchedAt).toBeTruthy();
  });

  it("a match happens when the other person likes second, too", () => {
    const target = NEUTRAL[0];
    expect(recordSwipe(db, ME, target, "like").matched).toBe(false);
    const theirs = recordSwipe(db, target, ME, "like");
    expect(theirs.matched).toBe(true);
    expect(theirs.match?.profile.id).toBe(ME);
    expect(getMatches(db, ME).map((m) => m.profile.id)).toEqual([target]);
  });

  it("rejects swiping on yourself or on a missing profile", () => {
    expectDiscoverError(() => recordSwipe(db, ME, ME, "like"), 400, "self_swipe");
    expectDiscoverError(() => recordSwipe(db, ME, 9999, "like"), 404, "not_found");
  });

  it("leaves nothing behind when a swipe is rejected", () => {
    expectDiscoverError(() => recordSwipe(db, ME, 9999, "like"), 404, "not_found");
    expect(getFeed(db, ME)).toHaveLength(SEED_PROFILES.length);
  });
});

describe("parseSwipeInput", () => {
  it("accepts a valid body", () => {
    expect(parseSwipeInput({ targetId: 3, action: "like" })).toEqual({ targetId: 3, action: "like" });
  });

  it.each([
    [null, "invalid_body"],
    ["like", "invalid_body"],
    [{ action: "like" }, "invalid_target"],
    [{ targetId: "3", action: "like" }, "invalid_target"],
    [{ targetId: 1.5, action: "like" }, "invalid_target"],
    [{ targetId: -2, action: "like" }, "invalid_target"],
    [{ targetId: 3 }, "invalid_action"],
    [{ targetId: 3, action: "superlike" }, "invalid_action"],
  ])("rejects %j", (body, code) => {
    expectDiscoverError(() => parseSwipeInput(body), 400, code);
  });
});

describe("GET /matches logic", () => {
  it("lists every mutual match, newest first, and nothing else", () => {
    recordSwipe(db, ME, LIKED_ME[0], "like");
    recordSwipe(db, ME, NEUTRAL[0], "like");
    recordSwipe(db, ME, LIKED_ME[1], "like");
    recordSwipe(db, ME, LIKED_ME[2], "pass");
    const ids = getMatches(db, ME).map((m) => m.profile.id);
    expect(ids).toEqual([LIKED_ME[1], LIKED_ME[0]]);
  });
});

describe("persistence", () => {
  it("keeps swipes and matches after the database is reopened", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-")), "p.db");
    const first = openDb(file);
    recordSwipe(first, ME, LIKED_ME[0], "like");
    recordSwipe(first, ME, NEUTRAL[0], "pass");
    first.close();

    const second = openDb(file);
    const feedIds = getFeed(second, ME).map((p) => p.id);
    expect(feedIds).not.toContain(LIKED_ME[0]);
    expect(feedIds).not.toContain(NEUTRAL[0]);
    expect(getMatches(second, ME).map((m) => m.profile.id)).toEqual([LIKED_ME[0]]);
    second.close();
  });
});

describe("resetViewer", () => {
  it("clears your swipes and matches but keeps other people's likes", () => {
    recordSwipe(db, ME, LIKED_ME[0], "like");
    resetViewer(db, ME);
    expect(getFeed(db, ME)).toHaveLength(SEED_PROFILES.length);
    expect(getMatches(db, ME)).toEqual([]);
    expect(recordSwipe(db, ME, LIKED_ME[0], "like").matched).toBe(true);
  });
});
