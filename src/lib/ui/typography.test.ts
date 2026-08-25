import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

describe("Bloom typography system", () => {
  it("defines the shared semantic type scale", () => {
    for (const token of [
      "--font-ui",
      "--font-brand",
      "--type-page-size",
      "--type-section-size",
      "--type-title-size",
      "--type-body-size",
      "--type-control-size",
      "--type-meta-size",
      "--type-overline-size",
      "--weight-regular",
      "--weight-medium",
      "--weight-semibold",
    ]) {
      expect(css).toContain(`${token}:`);
    }
  });

  it("does not reintroduce ad-hoc pixel sizes or numeric weights", () => {
    expect(css.match(/font-size:\s*\d+(?:\.\d+)?px/g) ?? []).toEqual([]);
    expect(css.match(/font-weight:\s*\d+/g) ?? []).toEqual([]);
  });

  it("reserves the brand face for brand and authentication display text", () => {
    const productTypefaceUses = [...css.matchAll(/font(?:-family)?:\s*[^;]*var\(--font-brand\)/g)];
    expect(productTypefaceUses).toHaveLength(4);
  });
});
