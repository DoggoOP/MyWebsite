import { LATTICE_SPEED, VELOCITY_LIMIT } from './constants';

/** A disc in lattice cells: the scan circle the air flows around. */
export type DiscCells = { col: number; row: number; radius: number };
/** A Lamb–Oseen vortex in lattice cells; gamma > 0 turns +col into +row. */
export type Vortex = { col: number; row: number; gamma: number; core: number };

/** The most vortices a street holds; the shader's uniform array has this many slots. */
export const MAX_VORTICES = 48;

// A cylinder near Re 500 sheds at Strouhal ~0.2 and the vortices travel at ~0.85 of the
// free stream, so same-sign vortices sit ~4.3 diameters apart, the rows ~0.28 of that apart
// (Kármán's stable ratio), each carrying a circulation near 1.6 U D.
const SPACING = 4.3;
const ROW_RATIO = 0.28;
const GAMMA = 1.6;
const FIRST = 1.4;
const CORE = 0.22;
const CORE_GROWTH = 0.015;

/**
 * The vortex street a disc sheds into air flowing down the page (+row), laid out from just
 * behind the disc to the last row, so the wake fills the page from the first frame.
 */
export function karmanStreet(disc: DiscCells, rows: number, speed = LATTICE_SPEED): Vortex[] {
  const d = 2 * disc.radius;
  if (!(d > 0)) return [];
  const half = (SPACING * d) / 2;
  const across = (ROW_RATIO * SPACING * d) / 2;
  const out: Vortex[] = [];
  for (let k = 0; out.length < MAX_VORTICES; k++) {
    const along = FIRST * d + k * half;
    const row = disc.row + along;
    if (row >= rows - 2) break;
    // Right-hand vortices spin +col into +row, so between the rows they push upstream.
    const side = k % 2 === 0 ? 1 : -1;
    out.push({
      col: disc.col + side * across,
      row,
      gamma: side * GAMMA * speed * d,
      core: (CORE + CORE_GROWTH * (along / d)) * d,
    });
  }
  return out;
}

/**
 * cot(π w / L) for w = x + i y: the sum over a row of images spaced L apart, in a form that
 * stays finite however far the row (large |y|) lies.
 */
export function periodicCot(x: number, y: number, L: number): [number, number] {
  const A = (2 * Math.PI * x) / L, B = (2 * Math.PI * y) / L;
  const e = Math.exp(-Math.abs(B));
  const sech = (2 * e) / (1 + e * e), t = (Math.sign(B) * (1 - e * e)) / (1 + e * e);
  // cot = (sinA·sech − i·t) / (1 − cosA·sech)
  const d = 1 - Math.cos(A) * sech;
  return [(Math.sin(A) * sech) / d, -t / d];
}

/** One street vortex's velocity at offset (dx, dy), with all its images across the periodic sides. */
function vortexVelocity(v: Vortex, dx: number, dy: number, cols: number): [number, number] {
  const w = dx - cols * Math.round(dx / cols);
  const r2 = w * w + dy * dy;
  if (r2 < 1e-9) return [0, 0];
  const [cotRe, cotIm] = periodicCot(dx, dy, cols);
  // u − i·v = (Γ / 2iL)·cot  →  u = Γ/(2L)·Im(cot), v = Γ/(2L)·Re(cot); Lamb–Oseen core on the nearest image.
  const k = (v.gamma / (2 * cols)) * (1 - Math.exp(-r2 / (v.core * v.core)));
  return [k * cotIm, k * cotRe];
}

/** Abramowitz–Stegun 7.1.26: erf to within 1.5e-7. */
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x < 0 ? -y : y;
}

/**
 * The street's mean cross-stream velocity along each row: in a periodic tunnel a vortex row
 * drives a uniform sideways stream of ∓Γ/2L above and below itself (smoothed across its core),
 * which the seed subtracts (pass as `drift` to streetVelocity). Subtracting a function of the
 * row alone keeps the flow divergence-free.
 */
export function streetDrift(cols: number, rows: number, street: Vortex[]): Float32Array {
  const out = new Float32Array(rows);
  for (const v of street) {
    const k = v.gamma / (2 * cols);
    for (let y = 0; y < rows; y++) out[y] -= k * erf((y - v.row) / v.core);
  }
  return out;
}

const clampV = (v: number) => (v > VELOCITY_LIMIT ? VELOCITY_LIMIT : v < -VELOCITY_LIMIT ? -VELOCITY_LIMIT : v);

/**
 * Start velocity at a cell: the free stream plus the street's vortices with their images across
 * the periodic sides, less the row's `drift` (streetDrift). Every row carries the inlet's flow
 * rate, so the start sets off no pressure waves. The flow bends around the disc by itself within
 * a few hundred steps, so the seed leaves that to the lattice.
 */
export function streetVelocity(
  col: number, row: number, cols: number, street: Vortex[], drift = 0, speed = LATTICE_SPEED,
): [number, number] {
  let ux = -drift, uy = speed;
  for (const v of street) {
    const [vx, vy] = vortexVelocity(v, col - v.col, row - v.row, cols);
    ux += vx;
    uy += vy;
  }
  return [clampV(ux), clampV(uy)];
}
