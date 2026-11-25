import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import type { UploadOptions } from "@/lib/api/uploads";
import { createPendingStore, memoryVault } from "./pending";
import { FilesGoneError, sendStudy } from "./send";

const draft = { modality: 1, urgency: "Routine" as const, price: "12", region: "", question: "" };
const result = { studyId: "s1", studyHash: "a".repeat(64), files: 2, duplicate: false };

async function setup() {
  localStorage.clear();
  const store = createPendingStore({ vault: memoryVault(), storage: () => localStorage });
  const pending = await store.begin("GFAC", draft, [
    new File([new Uint8Array(4)], "a.jpg"),
    new File([new Uint8Array(6)], "b.jpg"),
  ]);
  return { store, pending };
}

/** Uploads that finish at once, naming each upload after its file. */
const instant = async ({ file, uploadId, onCreated, onProgress }: UploadOptions) => {
  const id = uploadId ?? `u-${(file as File).name}`;
  if (!uploadId) onCreated?.(id);
  onProgress?.(file.size, file.size);
  return id;
};

describe("sendStudy", () => {
  it("uploads each file, makes the study and forgets the files", async () => {
    const { store, pending } = await setup();
    const createStudy = vi.fn(async () => result);
    const progress: number[] = [];
    const out = await sendStudy(
      { token: "t", pending, store, onProgress: (sent) => progress.push(sent) },
      { upload: instant, createStudy },
    );
    expect(out).toEqual({ studyId: "s1", studyHash: result.studyHash });
    expect(createStudy).toHaveBeenCalledWith("t", 1, ["u-a.jpg", "u-b.jpg"], {
      region: "",
      question: "",
    });
    expect(progress.at(-1)).toBe(10);
    expect(store.load("GFAC")).toMatchObject({ studyId: "s1" });
    expect(await store.file(pending, 0)).toBeNull();
  });

  it("carries on after a reload from the files that already arrived", async () => {
    const { store, pending } = await setup();
    const failing = vi.fn(async (o: UploadOptions) => {
      if ((o.file as File).name === "b.jpg") {
        o.onCreated?.("u-b.jpg");
        throw new ApiError(0, "network", "offline");
      }
      return instant(o);
    });
    await expect(
      sendStudy({ token: "t", pending, store }, { upload: failing, createStudy: vi.fn() }),
    ).rejects.toMatchObject({ code: "network" });

    const reloaded = store.load("GFAC");
    expect(reloaded?.files.map((f) => [f.uploadId, f.done])).toEqual([
      ["u-a.jpg", true],
      ["u-b.jpg", false],
    ]);
    const upload = vi.fn(instant);
    await sendStudy(
      { token: "t", pending: reloaded as NonNullable<typeof reloaded>, store },
      { upload, createStudy: async () => result },
    );
    expect(upload).toHaveBeenCalledTimes(1);
    expect(upload.mock.calls[0]?.[0].uploadId).toBe("u-b.jpg");
  });

  it("sends expired uploads again once", async () => {
    const { store, pending } = await setup();
    const createStudy = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(422, "rejected", "upload 1 was not found"))
      .mockResolvedValueOnce(result);
    const upload = vi.fn(instant);
    await sendStudy({ token: "t", pending, store }, { upload, createStudy });
    expect(upload).toHaveBeenCalledTimes(4);
    expect(createStudy).toHaveBeenCalledTimes(2);
  });

  it("returns at once when the study already exists", async () => {
    const { store, pending } = await setup();
    pending.studyId = "s9";
    pending.studyHash = "b".repeat(64);
    const upload = vi.fn(instant);
    expect(await sendStudy({ token: "t", pending, store }, { upload })).toEqual({
      studyId: "s9",
      studyHash: "b".repeat(64),
    });
    expect(upload).not.toHaveBeenCalled();
  });

  it("says so when the kept files are gone", async () => {
    const { store, pending } = await setup();
    await store.dropFiles(pending);
    await expect(
      sendStudy({ token: "t", pending, store }, { upload: instant }),
    ).rejects.toBeInstanceOf(FilesGoneError);
  });
});
