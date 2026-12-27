import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import type { Database } from "@/lib/supabase/database.types";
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
    const supabase = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { retry: false },
    });
    const { data, error } = await supabase.rpc(
      "heartbeat_has_shared_exercise",
      undefined,
      { get: true },
    );
    ok = !error && data === true;
  } catch {
    // Keep configuration and connection errors out of the response.
  }

  return NextResponse.json({ ok }, { status: ok ? 200 : 503, headers });
}
