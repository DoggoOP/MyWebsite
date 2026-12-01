// Small D2Q9 lattice-Boltzmann wake behind the nav avatar, air flowing left to right, drawn
// as the page wind's contour lines.
import { LEVELS, bandColor } from './flow/colormap';

const W = 148, H = 96, N = W * H;
const VIEW_X = 4, VIEW_W = 96, VIEW_Y = 20, VIEW_H = 56;
const CX = 37, CY = 48, R = 17;
const DX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const DY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
const WT = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const U = 0.085, OMEGA = 1.85;
/** Contour scale, the page wind's DEFAULT_REF. */
const REF = 0.02;

export function startNavFlow(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const obstacle = new Uint8Array(N);
  const f = new Float32Array(N * 9);
  const next = new Float32Array(N * 9);
  const ux = new Float32Array(N);
  const uy = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    obstacle[p] = ((x - CX) ** 2 + (y - CY) ** 2 < R ** 2) ? 1 : 0;
    const kick = x > CX + R && x < CX + 3 * R
      ? 0.018 * Math.sin((x - CX) * 0.19) * Math.cos((y - CY) * 0.13)
        * Math.exp(-(((y - CY) / 15) ** 2)) : 0;
    for (let k = 0; k < 9; k++) {
      const cu = DX[k] * U + DY[k] * kick;
      f[p * 9 + k] = WT[k] * (1 + 3 * cu + 4.5 * cu * cu - 1.5 * (U * U + kick * kick));
    }
  }
  let step = 0;
  function advance() {
    next.fill(0);
    step++;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (obstacle[p]) continue;
      let rho = 0, vx = 0, vy = 0;
      for (let k = 0; k < 9; k++) {
        const value = f[p * 9 + k];
        rho += value; vx += value * DX[k]; vy += value * DY[k];
      }
      if (!Number.isFinite(rho) || rho < 0.5 || rho > 1.5) rho = 1;
      vx = Math.max(-0.2, Math.min(0.2, vx / rho));
      vy = Math.max(-0.2, Math.min(0.2, vy / rho));
      ux[p] = vx; uy[p] = vy;
      const v2 = vx * vx + vy * vy;
      for (let k = 0; k < 9; k++) {
        const dot = DX[k] * vx + DY[k] * vy;
        const eq = WT[k] * rho * (1 + 3 * dot + 4.5 * dot * dot - 1.5 * v2);
        const post = f[p * 9 + k] + OMEGA * (eq - f[p * 9 + k]);
        const nx = x + DX[k];
        if (nx < 0 || nx >= W) continue;
        const ny = (y + DY[k] + H) % H;
        const q = ny * W + nx;
        if (obstacle[q]) next[p * 9 + OPP[k]] += post;
        else next[q * 9 + k] += post;
      }
    }
    for (let y = 0; y < H; y++) {
      const p = y * W;
      const inflow = U;
      const crossflow = 0.004 * Math.sin(step * 0.035 + y * 0.11);
      for (let k = 0; k < 9; k++) {
        const dot = DX[k] * inflow + DY[k] * crossflow;
        next[p * 9 + k] = WT[k] * (1 + 3 * dot + 4.5 * dot * dot - 1.5 * (inflow * inflow + crossflow * crossflow));
        next[(p + W - 1) * 9 + k] = next[(p + W - 2) * 9 + k];
      }
    }
    f.set(next);
  }
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  const CSS_W = 88, CSS_H = 48;
  const curl = new Float32Array(VIEW_W * VIEW_H);
  // The page wind's contour levels: log-spaced thresholds on |curl|, copper for one spin, silver for the other.
  const thresholds = Array.from({ length: LEVELS }, (_, k) => REF * 0.08 * Math.pow(1.45, k));
  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 3);
    if (canvas.width !== Math.round(CSS_W * dpr)) {
      canvas.width = Math.round(CSS_W * dpr);
      canvas.height = Math.round(CSS_H * dpr);
    }
    for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) {
      const simX = x + VIEW_X, simY = y + VIEW_Y, p = simY * W + simX;
      curl[y * VIEW_W + x] = obstacle[p] ? NaN
        : (uy[p + 1] - uy[p - 1] - ux[p + W] + ux[p - W]) * 0.5;
    }
    const sx = (CSS_W / VIEW_W) * dpr, sy = (CSS_H / VIEW_H) * dpr;
    const theme = scheme.matches ? 'dark' : 'light';
    ctx!.setTransform(1, 0, 0, 1, 0, 0);
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    ctx!.lineWidth = dpr;
    ctx!.lineCap = 'round';
    for (let k = 0; k < LEVELS; k++) for (const sign of [1, -1]) {
      const level = sign * thresholds[k];
      const [r, g, b, a] = bandColor(sign * (k + 1), theme);
      ctx!.strokeStyle = `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
      ctx!.beginPath();
      // Marching squares over cell centres; cells that touch the obstacle draw nothing.
      for (let y = 0; y < VIEW_H - 1; y++) for (let x = 0; x < VIEW_W - 1; x++) {
        const i = y * VIEW_W + x;
        const c0 = curl[i], c1 = curl[i + 1], c2 = curl[i + VIEW_W + 1], c3 = curl[i + VIEW_W];
        if (Number.isNaN(c0 + c1 + c2 + c3)) continue;
        const above = [c0, c1, c2, c3].map((c) => (sign > 0 ? c >= level : c <= level));
        if (above[0] === above[1] && above[1] === above[2] && above[2] === above[3]) continue;
        const pts: [number, number][] = [];
        const edge = (va: number, vb: number, xa: number, ya: number, xb: number, yb: number) => {
          const t = (level - va) / (vb - va);
          pts.push([(xa + (xb - xa) * t + 0.5) * sx, (ya + (yb - ya) * t + 0.5) * sy]);
        };
        if (above[0] !== above[1]) edge(c0, c1, x, y, x + 1, y);
        if (above[1] !== above[2]) edge(c1, c2, x + 1, y, x + 1, y + 1);
        if (above[2] !== above[3]) edge(c3, c2, x, y + 1, x + 1, y + 1);
        if (above[3] !== above[0]) edge(c0, c3, x, y, x, y + 1);
        for (let j = 0; j + 1 < pts.length; j += 2) {
          ctx!.moveTo(pts[j][0], pts[j][1]);
          ctx!.lineTo(pts[j + 1][0], pts[j + 1][1]);
        }
      }
      ctx!.stroke();
    }
  }
  let frame = 0;
  let last = 0;
  let stopped = false;
  function tick(time: number) {
    if (stopped) return;
    if (time - last > 32) {
      for (let i = 0; i < 7; i++) advance();
      draw();
      last = time;
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(frame); };
}
