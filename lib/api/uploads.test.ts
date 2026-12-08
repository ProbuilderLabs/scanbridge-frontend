import { afterEach, describe, expect, it, vi } from "vitest";
import { cancelUpload, RETRY_DELAYS, uploadFile, uploadOffset } from "./uploads";

const BASE = "http://api";
const noSleep = async (_ms: number) => {};

/** A tiny tus server: one upload at a time, with ways to make it misbehave. */
function fakeServer() {
  const state = {
    uploads: new Map<string, { length: number; bytes: number[] }>(),
    created: 0,
    /** Fail this many requests with no connection before answering. */
    drop: 0,
    /** Store the next chunk, then lose the answer, as on a dropped line. */
    loseAnswer: false,
    calls: [] as string[],
  };
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    state.calls.push(`${method} ${url.replace(BASE, "")}`);
    const headers = new Headers(init.headers);
    expect(headers.get("tus-resumable")).toBe("1.0.0");
    expect(headers.get("authorization")).toBe("Bearer t");
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (state.drop > 0) {
      state.drop -= 1;
      throw new TypeError("Failed to fetch");
    }
    const id = url.split("/v1/uploads/")[1];
    if (method === "POST") {
      state.created += 1;
      const newId = `u${state.created}`;
      state.uploads.set(newId, { length: Number(headers.get("upload-length")), bytes: [] });
      return new Response(null, {
        status: 201,
        headers: { location: `/v1/uploads/${newId}`, "upload-offset": "0" },
      });
    }
    const upload = id ? state.uploads.get(id) : undefined;
    if (!upload) return new Response(null, { status: 404 });
    if (method === "HEAD") {
      return new Response(null, {
        status: 200,
        headers: { "upload-offset": String(upload.bytes.length) },
      });
    }
    if (method === "DELETE") {
      state.uploads.delete(id as string);
      return new Response(null, { status: 204 });
    }
    const offset = Number(headers.get("upload-offset"));
    if (offset !== upload.bytes.length) {
      return new Response(JSON.stringify({ error: "offset_mismatch" }), {
        status: 409,
        headers: { "upload-offset": String(upload.bytes.length) },
      });
    }
    const chunk = new Uint8Array(await (init.body as Blob).arrayBuffer());
    upload.bytes.push(...chunk);
    if (state.loseAnswer) {
      state.loseAnswer = false;
      throw new TypeError("Failed to fetch");
    }
    return new Response(null, {
      status: 204,
      headers: { "upload-offset": String(upload.bytes.length) },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return state;
}

const file = (n: number) => new Blob([Uint8Array.from({ length: n }, (_, i) => i % 251)]);

describe("uploadFile", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates an upload, sends it in chunks and reports progress", async () => {
    const server = fakeServer();
    const created = vi.fn();
    const progress: number[] = [];
    const id = await uploadFile({
      token: "t",
      file: file(10),
      chunkBytes: 4,
      baseUrl: BASE,
      onCreated: created,
      onProgress: (sent) => progress.push(sent),
    });
    expect(id).toBe("u1");
    expect(created).toHaveBeenCalledWith("u1");
    expect(progress).toEqual([0, 4, 8, 10]);
    expect(server.uploads.get("u1")?.bytes).toEqual(Array.from({ length: 10 }, (_, i) => i));
  });

  it("resumes an earlier upload from where the API has it", async () => {
    const server = fakeServer();
    server.uploads.set("u9", { length: 6, bytes: [0, 1, 2, 3] });
    const created = vi.fn();
    const id = await uploadFile({
      token: "t",
      file: file(6),
      uploadId: "u9",
      chunkBytes: 4,
      baseUrl: BASE,
      onCreated: created,
    });
    expect(id).toBe("u9");
    expect(created).not.toHaveBeenCalled();
    expect(server.calls).toEqual(["HEAD /v1/uploads/u9", "PATCH /v1/uploads/u9"]);
    expect(server.uploads.get("u9")?.bytes).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("starts again when the API no longer has the upload", async () => {
    const server = fakeServer();
    const created = vi.fn();
    const id = await uploadFile({
      token: "t",
      file: file(3),
      uploadId: "gone",
      baseUrl: BASE,
      onCreated: created,
    });
    expect(id).toBe("u1");
    expect(created).toHaveBeenCalledWith("u1");
    expect(server.uploads.get("u1")?.bytes).toHaveLength(3);
  });

  it("retries a dropped chunk with backoff", async () => {
    const server = fakeServer();
    const sleep = vi.fn(noSleep);
    await uploadFile({ token: "t", file: file(8), chunkBytes: 4, baseUrl: BASE, sleep });
    server.drop = 2;
    await uploadFile({ token: "t", file: file(8), chunkBytes: 4, baseUrl: BASE, sleep });
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([RETRY_DELAYS[0], RETRY_DELAYS[1]]);
    expect(server.uploads.get("u2")?.bytes).toHaveLength(8);
  });

  it("does not send a chunk twice when its answer was lost", async () => {
    const server = fakeServer();
    server.loseAnswer = true;
    await uploadFile({ token: "t", file: file(8), chunkBytes: 4, baseUrl: BASE, sleep: noSleep });
    expect(server.uploads.get("u1")?.bytes).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(server.calls.filter((c) => c.startsWith("PATCH"))).toHaveLength(3);
  });

  it("gives up after the last retry so the caller can try later", async () => {
    const server = fakeServer();
    server.drop = RETRY_DELAYS.length + 1;
    await expect(
      uploadFile({ token: "t", file: file(4), baseUrl: BASE, sleep: noSleep }),
    ).rejects.toMatchObject({ code: "network" });
  });

  it("does not retry what the API refused", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "too_many", reason: "finish some" }), {
            status: 429,
          }),
      ),
    );
    const sleep = vi.fn(noSleep);
    await expect(
      uploadFile({ token: "t", file: file(4), baseUrl: BASE, sleep }),
    ).rejects.toMatchObject({ status: 429, code: "too_many", message: "finish some" });
    expect(sleep).not.toHaveBeenCalled();
  });

  it("stops when aborted", async () => {
    fakeServer();
    const controller = new AbortController();
    controller.abort();
    await expect(
      uploadFile({ token: "t", file: file(4), baseUrl: BASE, signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("uploadOffset and cancelUpload", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the offset, treats a missing upload as null and cancels", async () => {
    const server = fakeServer();
    server.uploads.set("u5", { length: 4, bytes: [1, 2] });
    expect(await uploadOffset("t", "u5", { baseUrl: BASE })).toBe(2);
    await cancelUpload("t", "u5", BASE);
    expect(await uploadOffset("t", "u5", { baseUrl: BASE })).toBeNull();
    await expect(cancelUpload("t", "u5", BASE)).resolves.toBeUndefined();
  });
});
