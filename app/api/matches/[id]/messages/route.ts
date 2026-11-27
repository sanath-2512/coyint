import { NextResponse, type NextRequest } from "next/server";
import { CURRENT_USER_ID, getDb } from "@/lib/db";
import { DiscoverError } from "@/lib/discover";
import { getConversation, parseMessageInput, sendMessage } from "@/lib/chat";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new DiscoverError("Match id must be a positive integer", 400, "invalid_id");
  }
  return id;
}

/** GET /matches/:id/messages: the conversation with a mutual match. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    return NextResponse.json(await getConversation(await getDb(), CURRENT_USER_ID, id));
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /matches/:id/messages { body } -> { message, reply } */
export async function POST(req: NextRequest, { params }: Ctx) {
  try {
    const id = parseId((await params).id);
    let json: unknown;
    try {
      json = await req.json();
    } catch {
      throw new DiscoverError("Body must be valid JSON", 400, "invalid_body");
    }
    const text = parseMessageInput(json);
    const result = await sendMessage(await getDb(), CURRENT_USER_ID, id, text);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
