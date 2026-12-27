// @vitest-environment node
import { GET } from "@/app/api/heartbeat/route";

const fetchSupabase = vi.fn<typeof fetch>();

function _request(authorization?: string) {
  return new Request("https://rep-pilot.example/api/heartbeat", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

beforeEach(() => {
  fetchSupabase.mockReset();
  vi.stubGlobal("fetch", fetchSupabase);
  vi.stubEnv("REPPILOT_HEARTBEAT_TOKEN", "test-heartbeat-token");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each([undefined, "Bearer fake-heartbeat-token", "Basic test-heartbeat-token"])(
  "rejects authorization %s before calling Supabase",
  async (authorization) => {
    const response = await GET(_request(authorization));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
    expect(await response.json()).toEqual({ ok: false });
    expect(fetchSupabase).not.toHaveBeenCalled();
  },
);

it("rejects requests when the token is not configured", async () => {
  vi.stubEnv("REPPILOT_HEARTBEAT_TOKEN", undefined);

  expect((await GET(_request("Bearer test-heartbeat-token"))).status).toBe(401);
  expect(fetchSupabase).not.toHaveBeenCalled();
});

it("makes one read-only RPC request per authorized heartbeat", async () => {
  fetchSupabase.mockImplementation(async () => Response.json(true));

  for (const authorization of ["Bearer test-heartbeat-token", "bearer test-heartbeat-token"]) {
    const response = await GET(_request(authorization));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
  }

  expect(fetchSupabase).toHaveBeenCalledTimes(2);
  for (const [url, options] of fetchSupabase.mock.calls) {
    expect(String(url)).toBe("https://example.supabase.co/rest/v1/rpc/heartbeat_has_shared_exercise");
    expect(options?.method).toBe("GET");
    expect(new Headers(options?.headers).get("apikey")).toBe("test-publishable-key");
    expect(options?.cache).toBe("no-store");
    expect(new Headers(options?.headers).has("authorization")).toBe(false);
  }
});

it.each([
  ["empty shared catalog", () => Response.json(false)],
  ["database error", () => Response.json({ message: "internal error" }, { status: 503 })],
  ["network error", () => { throw new Error("connection failed"); }],
])("returns a generic 503 for %s", async (_reason, respond) => {
  fetchSupabase.mockImplementation(async () => respond());

  const response = await GET(_request("Bearer test-heartbeat-token"));

  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ ok: false });
  expect(fetchSupabase).toHaveBeenCalledTimes(1);
});
