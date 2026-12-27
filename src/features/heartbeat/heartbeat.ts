import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { getSupabaseConfig } from "@/lib/supabase/env";

function _isAuthorized(request: Request): boolean {
  const expected = process.env.REPPILOT_HEARTBEAT_TOKEN;
  const supplied = request.headers
    .get("authorization")
    ?.match(/^Bearer +(\S+)$/i)?.[1];
  if (!expected || !supplied) return false;

  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return (
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  );
}

export async function handleHeartbeat(request: Request): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store" };
  if (!_isAuthorized(request)) {
    return NextResponse.json(
      { ok: false },
      { status: 401, headers: { ...headers, "WWW-Authenticate": "Bearer" } },
    );
  }

  let ok = false;
  try {
    const { url, publishableKey } = getSupabaseConfig();
    const response = await fetch(
      new URL("/rest/v1/rpc/heartbeat_has_shared_exercise", url),
      {
        method: "GET",
        headers: { apikey: publishableKey },
        cache: "no-store",
        redirect: "error",
      },
    );
    ok = response.ok && (await response.json()) === true;
  } catch {
    // Keep configuration and connection errors out of the response.
  }

  return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers });
}
