import { NextResponse } from "next/server";
import { CURRENT_USER_ID, getDb } from "@/lib/db";
import { getMatches } from "@/lib/discover";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /matches: the user's mutual matches, newest first. */
export async function GET() {
  try {
    return NextResponse.json({ matches: await getMatches(await getDb(), CURRENT_USER_ID) });
  } catch (err) {
    return errorResponse(err);
  }
}
