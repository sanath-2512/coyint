import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CURRENT_USER_ID as ME, openDb } from "../lib/db";
import { DiscoverError, getFeed, getMatches, recordSwipe } from "../lib/discover";

describe("concurrent swipes", () => {
  it("double-tapping like on the same profile saves one swipe and refuses the other", async () => {
    const db = await openDb(`file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-")), "c.db")}`);
    const results = await Promise.allSettled([
      recordSwipe(db, ME, 2, "like"),
      recordSwipe(db, ME, 2, "like"),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const refused = results.filter(
      (r) => r.status === "rejected" && (r.reason as DiscoverError).code === "already_swiped"
    );
    expect(ok).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect((await getMatches(db, ME)).map((m) => m.profile.id)).toEqual([2]);
    expect((await getFeed(db, ME)).map((p) => p.id)).not.toContain(2);
    db.close();
  });

  it("swipes on different profiles at the same time all succeed", async () => {
    const db = await openDb(`file:${path.join(fs.mkdtempSync(path.join(os.tmpdir(), "coy-")), "c2.db")}`);
    const ids = (await getFeed(db, ME, 8)).map((p) => p.id);
    await Promise.all(ids.map((id) => recordSwipe(db, ME, id, "pass")));
    expect(await getFeed(db, ME)).toHaveLength(32 - 8);
    db.close();
  });
});
