import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";

// Point the app at a throwaway database before the route modules load it.
process.env.COY_DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-api-")), "api.db");

type Routes = {
  feed: typeof import("../app/api/feed/route");
  swipe: typeof import("../app/api/swipe/route");
  matches: typeof import("../app/api/matches/route");
};
let routes: Routes;

beforeAll(async () => {
  routes = {
    feed: await import("../app/api/feed/route"),
    swipe: await import("../app/api/swipe/route"),
    matches: await import("../app/api/matches/route"),
  };
});

const swipe = (body: unknown) =>
  routes.swipe.POST(
    new NextRequest("http://localhost/api/swipe", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  );
const feed = (qs = "") => routes.feed.GET(new NextRequest(`http://localhost/api/feed${qs}`));

describe("HTTP API", () => {
  it("GET /feed returns profiles", async () => {
    const res = await feed();
    expect(res.status).toBe(200);
    const { profiles } = await res.json();
    expect(profiles.length).toBeGreaterThanOrEqual(30);
  });

  it("GET /feed validates limit", async () => {
    expect((await feed("?limit=3")).status).toBe(200);
    expect((await (await feed("?limit=3")).json()).profiles).toHaveLength(3);
    expect((await feed("?limit=abc")).status).toBe(400);
    expect((await feed("?limit=0")).status).toBe(400);
  });

  it("POST /swipe records a like, reports a match and the profile leaves the feed", async () => {
    // Aarav (id 2) liked the user in the seed data.
    const res = await swipe({ targetId: 2, action: "like" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.matched).toBe(true);
    expect(body.match.profile.name).toBe("Aarav");

    const ids = (await (await feed()).json()).profiles.map((p: { id: number }) => p.id);
    expect(ids).not.toContain(2);

    const matches = (await (await routes.matches.GET()).json()).matches;
    expect(matches.map((m: { profile: { id: number } }) => m.profile.id)).toEqual([2]);
  });

  it("POST /swipe returns 409 for a repeat swipe and 400/404 for bad input", async () => {
    expect((await swipe({ targetId: 2, action: "pass" })).status).toBe(409);
    expect((await swipe({ targetId: 2, action: "nope" })).status).toBe(400);
    expect((await swipe("{not json")).status).toBe(400);
    expect((await swipe({ targetId: 4242, action: "like" })).status).toBe(404);
    const err = await (await swipe({ targetId: 4242, action: "like" })).json();
    expect(err.error.code).toBe("not_found");
  });
});

describe("HTTP chat API", () => {
  it("POST then GET /matches/:id/messages for a match", async () => {
    const mod = await import("../app/api/matches/[id]/messages/route");
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
    // Aarav (id 2) was matched in the tests above.
    const post = await mod.POST(
      new NextRequest("http://localhost/api/matches/2/messages", {
        method: "POST",
        body: JSON.stringify({ body: "hello" }),
      }),
      ctx("2")
    );
    expect(post.status).toBe(201);
    const get = await mod.GET(new NextRequest("http://localhost/api/matches/2/messages"), ctx("2"));
    const convo = await get.json();
    expect(convo.messages.map((m: { body: string }) => m.body)[0]).toBe("hello");
    expect(convo.messages).toHaveLength(2);

    // Ananya (id 5) liked the user but isn't matched: same 404 as anyone else.
    const refused = await mod.GET(new NextRequest("http://localhost/api/matches/5/messages"), ctx("5"));
    expect(refused.status).toBe(404);
    const bad = await mod.GET(new NextRequest("http://localhost/api/matches/abc/messages"), ctx("abc"));
    expect(bad.status).toBe(400);
  });
});
