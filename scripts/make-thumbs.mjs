// Card-sized WebP copies of each project's cover image, so the home page grid loads a few
// hundred KB instead of several MB. ProjectCard uses them when present and falls back to the
// original otherwise, so a machine without sharp still builds.
import { readdir, readFile, stat, mkdir } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const root = new URL('../', import.meta.url);
const out = new URL('public/assets/thumbs/', root);
export const WIDTHS = [640, 1200];

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.warn('[thumbs] sharp is unavailable; cards use the original images');
  process.exit(0);
}

const dir = new URL('src/content/projects/', root);
const covers = new Set();
for (const file of await readdir(dir)) {
  if (file.startsWith('_') || !/\.mdx?$/.test(file)) continue;
  const m = (await readFile(new URL(file, dir), 'utf8')).match(/^coverImage:\s*(\S+)/m);
  if (m) covers.add(m[1].replace(/^['"]|['"]$/g, ''));
}

await mkdir(out, { recursive: true });
const mtime = async (url) => (await stat(url).catch(() => null))?.mtimeMs ?? -1;
let made = 0;
for (const cover of covers) {
  const src = new URL(`public${cover}`, root);
  const srcTime = await mtime(src);
  if (srcTime < 0) { console.warn(`[thumbs] missing ${cover}`); continue; }
  const name = basename(cover, extname(cover));
  for (const w of WIDTHS) {
    const dest = new URL(`${name}-${w}.webp`, out);
    if ((await mtime(dest)) >= srcTime) continue;
    await sharp(src.pathname).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toFile(dest.pathname);
    made++;
  }
}
console.log(`[thumbs] ${made} written, ${covers.size} covers`);
