import { NextResponse } from "next/server";
import { CURRENT_USER_ID, getDb } from "@/lib/db";
import { resetViewer } from "@/lib/discover";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** POST /api/reset: demo helper that clears your swipes so you can replay the deck. */
export async function POST() {
  try {
    await resetViewer(await getDb(), CURRENT_USER_ID);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
