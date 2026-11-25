import { describe, expect, it } from "vitest";
import { computePhotoStats, type RegionPixels } from "./photoColor";

function pixelRegion(colors: Array<[number, number, number]>): RegionPixels {
  const data = new Uint8ClampedArray(colors.length * 4);
  colors.forEach(([r, g, b], index) => {
    data[index * 4] = r;
    data[index * 4 + 1] = g;
    data[index * 4 + 2] = b;
    data[index * 4 + 3] = 255;
  });
  return { data, width: colors.length, height: 1 };
}

function fill(count: number, color: [number, number, number]): Array<[number, number, number]> {
  return Array.from({ length: count }, () => color);
}

const WARM: [number, number, number] = [205, 150, 120];
const TEAL: [number, number, number] = [65, 138, 136];
const MIXED: Array<[number, number, number]> = [
  ...fill(50, WARM),
  ...fill(50, TEAL),
];

describe("computePhotoStats", () => {
  it("computes warm skin-tone statistics", () => {
    const stats = computePhotoStats(pixelRegion(fill(100, WARM)));
    expect(stats).not.toBeNull();
    expect(stats?.meanR).toBeCloseTo(205, 0);
    expect(stats?.meanG).toBeCloseTo(150, 0);
    expect(stats?.meanB).toBeCloseTo(120, 0);
    expect(stats?.warmFraction).toBe(1);
    expect(stats?.rMinusB).toBeCloseTo(85, 0);
  });

  it("computes teal statistics with a negative red-minus-blue", () => {
    const stats = computePhotoStats(pixelRegion(fill(100, TEAL)));
    expect(stats).not.toBeNull();
    expect(stats?.warmFraction).toBe(0);
    expect(stats?.rMinusB).toBeLessThan(0);
  });

  it("handles a half-warm half-teal mix", () => {
    const stats = computePhotoStats(pixelRegion(MIXED));
    expect(stats).not.toBeNull();
    expect(stats?.warmFraction).toBeCloseTo(0.5, 2);
  });

  it("ignores pixels that are too dark or too bright", () => {
    const colors: Array<[number, number, number]> = [
      ...fill(50, WARM),
      [10, 5, 2],
      [250, 250, 250],
    ];
    const stats = computePhotoStats(pixelRegion(colors));
    expect(stats?.warmFraction).toBe(1);
    expect(stats?.meanR).toBeCloseTo(205, 0);
  });

  it("returns null when every pixel is filtered out", () => {
    const stats = computePhotoStats(pixelRegion([[5, 5, 5]]));
    expect(stats).toBeNull();
  });
});
