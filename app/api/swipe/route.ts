import { NextResponse, type NextRequest } from "next/server";
import { CURRENT_USER_ID, getDb } from "@/lib/db";
import { DiscoverError, parseSwipeInput, recordSwipe } from "@/lib/discover";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** POST /swipe { targetId, action: "like" | "pass" } -> { matched, match? } */
export async function POST(req: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new DiscoverError("Body must be valid JSON", 400, "invalid_body");
    }
    const { targetId, action } = parseSwipeInput(body);
    const result = await recordSwipe(await getDb(), CURRENT_USER_ID, targetId, action);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
