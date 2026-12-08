import { describe, expect, it } from "vitest";
import { createPendingStore, memoryVault } from "./pending";

const draft = {
  modality: 1,
  urgency: "Stat" as const,
  price: "25",
  region: "Chest",
  question: "TB?",
};
const photo = (name: string, bytes: number[]) =>
  new File([Uint8Array.from(bytes)], name, { type: "image/jpeg" });

function setup() {
  const vault = memoryVault();
  const store = createPendingStore({ vault, storage: () => localStorage });
  return { vault, store };
}

describe("pending cases", () => {
  it("keeps the case and its cleaned files until cleared", async () => {
    localStorage.clear();
    const { store } = setup();
    await store.begin("GFAC", draft, [photo("a.jpg", [1, 2]), photo("b.jpg", [3])]);

    const loaded = store.load("GFAC");
    expect(loaded).toMatchObject({ ...draft, studyId: null, caseId: null });
    expect(loaded?.files.map((f) => [f.name, f.size, f.done])).toEqual([
      ["a.jpg", 2, false],
      ["b.jpg", 1, false],
    ]);
    const file = await store.file(loaded as NonNullable<typeof loaded>, 1);
    expect(file?.name).toBe("b.jpg");
    expect(Array.from(new Uint8Array(await (file as File).arrayBuffer()))).toEqual([3]);

    await store.clear("GFAC");
    expect(store.load("GFAC")).toBeNull();
    expect(await store.file(loaded as NonNullable<typeof loaded>, 1)).toBeNull();
  });

  it("keeps each account's case apart", async () => {
    localStorage.clear();
    const { store } = setup();
    await store.begin("GFAC", draft, [photo("a.jpg", [1])]);
    expect(store.load("GOTHER")).toBeNull();
  });

  it("saves progress and drops files once sent", async () => {
    localStorage.clear();
    const { store } = setup();
    const pending = await store.begin("GFAC", draft, [photo("a.jpg", [1])]);
    pending.files[0] = { ...(pending.files[0] as (typeof pending.files)[0]), uploadId: "u1" };
    pending.studyId = "s1";
    store.save(pending);
    expect(store.load("GFAC")).toMatchObject({ studyId: "s1", files: [{ uploadId: "u1" }] });
    await store.dropFiles(pending);
    expect(await store.file(pending, 0)).toBeNull();
    expect(store.load("GFAC")?.studyId).toBe("s1");
  });

  it("ignores records it cannot read", () => {
    localStorage.clear();
    localStorage.setItem("scanbridge.pending.GFAC", "{not json");
    expect(setup().store.load("GFAC")).toBeNull();
    localStorage.setItem("scanbridge.pending.GFAC", JSON.stringify({ version: 2 }));
    expect(setup().store.load("GFAC")).toBeNull();
  });
});
