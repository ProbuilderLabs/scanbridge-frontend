// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface LighthouseConfig {
  ci: {
    collect: {
      url: string[];
      settings: {
        formFactor: string;
        throttling: { cpuSlowdownMultiplier: number };
      };
    };
    assert: {
      assertions: Record<string, [string, { minScore?: number; maxNumericValue?: number }]>;
    };
  };
}

describe("lighthouserc.json mobile performance budget", () => {
  const raw = readFileSync(path.resolve(process.cwd(), "lighthouserc.json"), "utf8");
  const config = JSON.parse(raw) as LighthouseConfig;

  it("targets /, /sign-in, and /facility/new with mobile throttling", () => {
    expect(config.ci.collect.url).toEqual([
      "http://localhost:3000/",
      "http://localhost:3000/sign-in",
      "http://localhost:3000/facility/new",
    ]);
    expect(config.ci.collect.settings.formFactor).toBe("mobile");
    expect(config.ci.collect.settings.throttling.cpuSlowdownMultiplier).toBeGreaterThanOrEqual(4);
  });

  it("enforces >= 85 performance score and 300 KB JS budget as hard errors", () => {
    const perf = config.ci.assert.assertions["categories:performance"];
    const scriptSize = config.ci.assert.assertions["resource-summary:script:size"];

    expect(perf[0]).toBe("error");
    expect(perf[1].minScore).toBeGreaterThanOrEqual(0.85);
    expect(scriptSize[0]).toBe("error");
    expect(scriptSize[1].maxNumericValue).toBeLessThanOrEqual(307200);
  });
});
