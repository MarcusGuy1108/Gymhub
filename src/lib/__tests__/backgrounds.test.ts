import { backgroundCss } from '../backgrounds';

const colors = ['#C94A06', '#0E6FA8', '#EE8A4C'];

describe('backgroundCss', () => {
  it('is empty for plain', () => {
    expect(backgroundCss('plain', colors, 1)).toBeUndefined();
  });

  it('makes two faint linear washes for gradient', () => {
    expect(backgroundCss('gradient', colors, 1)).toBe(
      'linear-gradient(165deg, rgba(201, 74, 6, 0.160) 0%, rgba(0, 0, 0, 0) 45%), linear-gradient(345deg, rgba(14, 111, 168, 0.120) 0%, rgba(0, 0, 0, 0) 50%)',
    );
  });

  it('makes four soft blobs that are stable per seed and change between seeds', () => {
    const a = backgroundCss('random', colors, 42)!;
    expect(a.match(/radial-gradient\(circle at \d+% \d+%/g)).toHaveLength(4);
    expect(backgroundCss('random', colors, 42)).toBe(a);
    expect(backgroundCss('random', colors, 43)).not.toBe(a);
    // Faint enough not to fight the content.
    for (const alpha of a.match(/, (0\.\d+)\) 0%/g)!) expect(parseFloat(alpha.slice(2))).toBeLessThan(0.16);
  });
});
