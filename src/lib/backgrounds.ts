export type BackgroundStyle = 'plain' | 'gradient' | 'random';

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`;
}

/** Small seeded PRNG so a "random" design stays put until the next launch. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * CSS background-image for a screen: soft washes of the theme colours, kept
 * faint so text and cards stay easy to read. `strength` lifts them on dark backgrounds.
 */
export function backgroundCss(style: BackgroundStyle, colors: string[], seed: number, strength = 1): string | undefined {
  if (style === 'plain' || !colors.length) return undefined;
  if (style === 'gradient') {
    return [
      `linear-gradient(165deg, ${rgba(colors[0], 0.16 * strength)} 0%, rgba(0, 0, 0, 0) 45%)`,
      `linear-gradient(345deg, ${rgba(colors[1 % colors.length], 0.12 * strength)} 0%, rgba(0, 0, 0, 0) 50%)`,
    ].join(', ');
  }
  const rand = mulberry32(seed);
  return Array.from({ length: 4 }, (_, i) => {
    const x = Math.round(rand() * 100);
    const y = Math.round(rand() * 100);
    const r = 28 + Math.round(rand() * 24);
    const a = (0.08 + rand() * 0.07) * strength;
    return `radial-gradient(circle at ${x}% ${y}%, ${rgba(colors[i % colors.length], a)} 0%, rgba(0, 0, 0, 0) ${r}%)`;
  }).join(', ');
}
