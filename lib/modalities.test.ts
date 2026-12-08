import { describe, expect, it } from "vitest";
import { MODALITIES } from "./modalities";

describe("modalities", () => {
  it("match the flags in scanbridge-contracts", () => {
    expect(Object.fromEntries(MODALITIES.map((m) => [m.key, m.flag]))).toEqual({
      XRAY: 1,
      ECG: 2,
      ULTRASOUND: 4,
      ECHO: 8,
      CT: 16,
      MRI: 32,
      MAMMOGRAM: 64,
      EEG: 128,
    });
  });

  it("ships X-ray and ECG first", () => {
    expect(MODALITIES.filter((m) => m.phase === "mvp").map((m) => m.key)).toEqual(["XRAY", "ECG"]);
  });
});
