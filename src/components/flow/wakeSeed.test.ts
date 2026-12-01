import { test, expect } from 'vitest';
import { LATTICE_SPEED, VELOCITY_LIMIT } from './constants';
import { CpuLbm } from './lbmCpu';
import { MAX_VORTICES, karmanStreet, streetDrift, streetVelocity } from './wakeSeed';

const disc = { col: 50, row: 40, radius: 10 };

test('the street alternates sides and signs down the page at Kármán spacing', () => {
  const street = karmanStreet(disc, 400);
  expect(street[0].row).toBeCloseTo(40 + 1.4 * 20);
  expect(street[1].row - street[0].row).toBeCloseTo((4.3 * 20) / 2);
  expect(street[0].col).toBeGreaterThan(50);
  expect(street[1].col).toBeLessThan(50);
  expect(Math.abs(street[0].col - street[1].col)).toBeCloseTo(0.28 * 4.3 * 20);
  expect(Math.sign(street[0].gamma)).toBe(1);
  expect(Math.sign(street[1].gamma)).toBe(-1);
  expect(street.at(-1)!.row).toBeLessThan(398);
  expect(street.at(-1)!.core).toBeGreaterThan(street[0].core); // cores spread downstream
});

test('a long page caps the street and a zero disc has none', () => {
  expect(karmanStreet({ col: 50, row: 0, radius: 1 }, 100_000)).toHaveLength(MAX_VORTICES);
  expect(karmanStreet({ col: 50, row: 0, radius: 0 }, 400)).toEqual([]);
});

test('the start flow keeps every row at the inlet flow rate and runs slow down the wake', () => {
  const street = karmanStreet(disc, 400);
  const drift = streetDrift(100, 400, street);
  const [ux0, uy0] = streetVelocity(50, -400, 100, street, drift[0]);
  expect(uy0).toBeCloseTo(LATTICE_SPEED, 3); // far upstream: the free stream
  expect(ux0).toBeCloseTo(0, 3);
  for (const row of [15, 70, 151, 200]) {
    let flux = 0, side = 0;
    for (let x = 0; x < 100; x++) {
      const [ux, uy] = streetVelocity(x, row, 100, street, drift[row]);
      flux += uy;
      side += ux;
    }
    expect(flux / 100).toBeCloseTo(LATTICE_SPEED, 5);
    expect(side / 100).toBeCloseTo(0, 4);
  }
  const v = street[2];
  const [, between] = streetVelocity(50, v.row, 100, street);
  expect(between).toBeLessThan(LATTICE_SPEED); // the wake runs slow on its centreline
});

test('the start flow stays inside the velocity limit and wraps the sides', () => {
  const strong = [{ col: 10, row: 10, gamma: 50, core: 1 }];
  const [ux, uy] = streetVelocity(11, 10, 100, strong);
  expect(Math.abs(ux)).toBeLessThanOrEqual(VELOCITY_LIMIT);
  expect(Math.abs(uy)).toBeLessThanOrEqual(VELOCITY_LIMIT);
  const near = streetVelocity(98, 20, 100, [{ col: 1, row: 20, gamma: 1, core: 2 }]);
  const wrapped = streetVelocity(4, 20, 100, [{ col: 7, row: 20, gamma: 1, core: 2 }]);
  expect(near[1]).toBeCloseTo(wrapped[1], 3); // 3 cells left across the seam, same as 3 cells left inside
});

test('CpuLbm.seedStreet leaves swirl behind the disc on the first frame', () => {
  const lbm = new CpuLbm(100, 300);
  const mask = new Uint8Array(100 * 300);
  for (let y = 30; y <= 50; y++) for (let x = 40; x <= 60; x++) if ((x - 50) ** 2 + (y - 40) ** 2 <= 100) mask[y * 100 + x] = 1;
  lbm.setMask(mask);
  lbm.seedStreet(karmanStreet(disc, 300));
  lbm.step(1);
  const w = lbm.vorticity();
  let far = 0;
  for (let y = 200; y < 290; y++) for (let x = 0; x < 100; x++) far = Math.max(far, Math.abs(w[y * 100 + x]));
  expect(far).toBeGreaterThan(1e-3); // swirl already 15 diameters downstream
});

test('subtracting the row drift leaves no net sideways flow along any row', () => {
  const cols = 120;
  const street = karmanStreet({ col: 60, row: 20, radius: 8 }, 300);
  const drift = streetDrift(cols, 300, street);
  for (const row of [60, 130, 200]) { // rows with an odd vortex count on each side
    let raw = 0, net = 0;
    for (let x = 0; x < cols; x++) {
      raw += streetVelocity(x, row, cols, street)[0];
      net += streetVelocity(x, row, cols, street, drift[row])[0];
    }
    expect(Math.abs(net / cols)).toBeLessThan(1e-6);
    expect(Math.abs(raw / cols)).toBeGreaterThan(1e-5); // without it, the row drifts
  }
});
