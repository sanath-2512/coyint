import { NextResponse, type NextRequest } from "next/server";
import { CURRENT_USER_ID, getDb } from "@/lib/db";
import { getFeed } from "@/lib/discover";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /feed: profiles the user has not swiped on yet. Optional ?limit=N. */
export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get("limit");
    const limit = raw === null ? undefined : Number(raw);
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
      return NextResponse.json(
        { error: { code: "invalid_limit", message: "limit must be an integer from 1 to 100" } },
        { status: 400 }
      );
    }
    const profiles = await getFeed(await getDb(), CURRENT_USER_ID, limit);
    return NextResponse.json({ profiles });
  } catch (err) {
    return errorResponse(err);
  }
}
