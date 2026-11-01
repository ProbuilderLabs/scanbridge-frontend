import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, request } from "./http";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("request", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the token and JSON body and validates the answer", async () => {
    const fetchMock = vi.fn(async () => json(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await request("/v1/x", z.object({ ok: z.boolean() }), {
      method: "POST",
      body: { a: 1 },
      token: "t",
      baseUrl: "http://api",
    });
    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/v1/x");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer t");
    expect(headers.get("content-type")).toBe("application/json");
    expect(init.body).toBe('{"a":1}');
  });

  it("leaves the content type to the browser for uploads", async () => {
    const fetchMock = vi.fn(async () => json(201, {}));
    vi.stubGlobal("fetch", fetchMock);
    await request("/v1/studies", z.object({}), { method: "POST", body: new FormData() });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers).has("content-type")).toBe(false);
  });

  it("turns API errors into ApiError with the reason", async () => {
    vi.stubGlobal("fetch", async () => json(422, { error: "rejected", reason: "add a file" }));
    const error = await request("/v1/x", z.object({})).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, code: "rejected", message: "add a file" });
  });

  it("reports network failures and bad answers", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("failed");
    });
    await expect(request("/v1/x", z.object({}))).rejects.toMatchObject({ code: "network" });

    vi.stubGlobal("fetch", async () => json(200, { nope: 1 }));
    await expect(request("/v1/x", z.object({ ok: z.boolean() }))).rejects.toMatchObject({
      code: "bad_response",
    });
  });
});
