export const LEVELS = 8;

export type Theme = 'light' | 'dark';

/** Fill opacity inside a band (|band| >= 1); the band-edge lines carry the LUT colour at its own alpha. */
export const FILL_ALPHA = 0.1;
/** Band-edge line width in CSS px. */
export const LINE_WIDTH_PX = 1.25;
export type Rgba = [number, number, number, number];

/** Signed band index in -LEVELS..LEVELS; 0 sits below the first threshold. */
export function bandOf(w: number, ref: number): number {
  if (!(ref > 0) || w === 0) return 0;
  const a = Math.abs(w);
  let band = 0;
  for (let k = 0; k < LEVELS; k++) {
    if (a >= ref * 0.08 * Math.pow(1.45, k)) band = k + 1;
    else break;
  }
  return w < 0 ? -band : band;
}

/**
 * The site's two colours: copper for one spin, steel blue for the other. Each ramp runs from a
 * soft tint at the first contour to the full colour at the strongest; on the dark page the
 * strong end gets brighter, on the light page darker.
 */
const RAMPS: Record<Theme, { copper: [string, string]; steel: [string, string] }> = {
  light: { copper: ['#dba98c', '#8f4220'], steel: ['#9cb9ca', '#244a62'] },
  dark: { copper: ['#7a4128', '#f0a070'], steel: ['#2f5268', '#9cc6de'] },
};

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function bandColor(band: number, theme: Theme): Rgba {
  if (band === 0) return [0, 0, 0, 0];
  const t = (Math.min(Math.abs(band), LEVELS) - 1) / (LEVELS - 1);
  const [from, to] = (band > 0 ? RAMPS[theme].copper : RAMPS[theme].steel).map(hex);
  const [r, g, b] = from.map((c, i) => Math.round(c + (to[i] - c) * t));
  return [r, g, b, 210 + 5 * Math.abs(band)];
}

/** 2 * LEVELS + 1 RGBA entries (band-edge line colours); index = band + LEVELS. */
export function buildLut(theme: Theme): Uint8Array {
  const lut = new Uint8Array((2 * LEVELS + 1) * 4);
  for (let band = -LEVELS; band <= LEVELS; band++) {
    lut.set(bandColor(band, theme), (band + LEVELS) * 4);
  }
  return lut;
}
