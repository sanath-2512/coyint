import { NextResponse } from "next/server";
import { DiscoverError } from "./discover";

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof DiscoverError) {
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
  console.error(err);
  return NextResponse.json(
    { error: { code: "internal", message: "Something went wrong" } },
    { status: 500 }
  );
}
