// A seamless topographic contour map: isolines of a periodic height field, written to
// public/assets/topo.svg. Pages use the svg as a CSS mask over a theme colour, so one file
// serves light and dark mode. Run by hand (`node scripts/make-topo.mjs`); the output is committed.
import { writeFile } from 'node:fs/promises';

const T = 720; // tile size in px; the field repeats every T in both directions
const STEP = 8; // sample spacing
const LEVELS = 16;

// Deterministic pseudo-random numbers, so the map never changes between runs.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// Sum of sines with whole-number frequencies over the tile, so the field tiles exactly.
const waves = [];
const wave = () => {
  const k = Math.round(rand() * 6) - 3, l = Math.round(rand() * 6) - 3;
  return { k, l, a: k || l ? 1 / Math.hypot(k, l) ** 1.7 : 0, p: rand() * 2 * Math.PI };
};
for (let i = 0; i < 14; i++) waves.push(wave());
const warpX = Array.from({ length: 4 }, wave), warpY = Array.from({ length: 4 }, wave);
const sum = (ws, x, y) => ws.reduce((s, w) => s + w.a * Math.sin((2 * Math.PI * (w.k * x + w.l * y)) / T + w.p), 0);
// A periodic warp bends the sine lattice into irregular hills and valleys.
const field = (x, y) => sum(waves, x + 55 * sum(warpX, x, y), y + 55 * sum(warpY, x, y));

const N = T / STEP;
const h = [];
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) h.push(field(i * STEP, j * STEP));
const at = (i, j) => h[j * (N + 1) + i];
const lo = Math.min(...h), hi = Math.max(...h);

const key = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
const paths = [];
for (let n = 1; n <= LEVELS; n++) {
  const level = lo + ((hi - lo) * n) / (LEVELS + 1);
  // Marching squares: one or two segments per cell.
  const segs = [];
  const cross = (i0, j0, i1, j1) => {
    const a = at(i0, j0), b = at(i1, j1), t = (level - a) / (b - a);
    return [(i0 + (i1 - i0) * t) * STEP, (j0 + (j1 - j0) * t) * STEP];
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].map((v) => v > level);
    const edges = [];
    if (c[0] !== c[1]) edges.push(cross(i, j, i + 1, j));
    if (c[1] !== c[2]) edges.push(cross(i + 1, j, i + 1, j + 1));
    if (c[2] !== c[3]) edges.push(cross(i, j + 1, i + 1, j + 1));
    if (c[3] !== c[0]) edges.push(cross(i, j, i, j + 1));
    if (edges.length === 2) segs.push(edges);
    if (edges.length === 4) segs.push([edges[0], edges[1]], [edges[2], edges[3]]);
  }
  // Chain segments into polylines through shared endpoints.
  const ends = new Map();
  const add = (p, s) => (ends.get(key(p)) ?? ends.set(key(p), []).get(key(p))).push(s);
  segs.forEach((s, idx) => { add(s[0], idx); add(s[1], idx); });
  const used = new Uint8Array(segs.length);
  for (let s0 = 0; s0 < segs.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    let line = [segs[s0][0], segs[s0][1]];
    for (let pass = 0; pass < 2; pass++) {
      for (;;) {
        const end = line[line.length - 1];
        const next = ends.get(key(end)).find((s) => !used[s]);
        if (next === undefined) break;
        used[next] = 1;
        const [a, b] = segs[next];
        line.push(key(a) === key(end) ? b : a);
      }
      line = line.reverse();
    }
    if (line.length > 3) paths.push(line);
  }
}

const d = paths.map((line) => 'M' + line.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L')).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}" viewBox="0 0 ${T} ${T}">`
  + `<path d="${d}" fill="none" stroke="#000" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round"/></svg>\n`;
await writeFile(new URL('../public/assets/topo.svg', import.meta.url), svg);
console.log(`[topo] ${paths.length} lines, ${(svg.length / 1024).toFixed(1)} KB`);
