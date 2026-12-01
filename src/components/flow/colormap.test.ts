import { test, expect } from 'vitest';
import { bandOf, bandColor, buildLut, FILL_ALPHA, LINE_WIDTH_PX } from './colormap';

test('below the first contour is transparent', () => {
  expect(bandOf(0.05, 1)).toBe(0);
  expect(bandColor(0, 'light')[3]).toBe(0);
});
test('band index grows on a log scale and saturates', () => {
  expect(bandOf(0.081, 1)).toBe(1);
  expect(bandOf(-0.081, 1)).toBe(-1);
  expect(bandOf(50, 1)).toBe(8);
});
test('one spin draws in copper and the other in silver, stronger bands in deeper colour', () => {
  for (const theme of ['light', 'dark'] as const) {
    const [rP, , bP] = bandColor(4, theme);
    const [rN, , bN] = bandColor(-4, theme);
    expect(rP).toBeGreaterThan(bP + 40); // copper: red over blue
    expect(Math.abs(bN - rN)).toBeLessThan(24); // silver: near neutral
    expect(bN).toBeGreaterThanOrEqual(rN); // and a touch cool
  }
  const lum = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  expect(lum(bandColor(8, 'light'))).toBeLessThan(lum(bandColor(1, 'light'))); // darker on paper
  expect(lum(bandColor(-8, 'dark'))).toBeGreaterThan(lum(bandColor(-1, 'dark'))); // brighter on ink
});
test('lut is 17 entries', () => {
  expect(buildLut('dark')).toHaveLength(68);
});
test('a zero or negative reference yields no band', () => {
  expect(bandOf(0, 1)).toBe(0);
  expect(bandOf(1, 0)).toBe(0);
  expect(bandOf(-1, -1)).toBe(0);
});
test('band-edge lines are near opaque and fills stay faint', () => {
  for (let band = 1; band <= 8; band++) expect(bandColor(band, 'dark')[3]).toBeGreaterThanOrEqual(210);
  expect(FILL_ALPHA).toBeGreaterThan(0);
  expect(FILL_ALPHA).toBeLessThanOrEqual(0.12);
  expect(LINE_WIDTH_PX).toBeCloseTo(1.25);
});
