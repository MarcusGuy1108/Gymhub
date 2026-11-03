import { formatClock, parseClock } from '../format';

describe('clock times', () => {
  const base = new Date(2026, 10, 3, 18, 40).getTime();
  it('parses HH:MM on the same day', () => {
    expect(parseClock('17:05', base)).toBe(new Date(2026, 10, 3, 17, 5).getTime());
    expect(parseClock('7.30', base)).toBe(new Date(2026, 10, 3, 7, 30).getTime());
    expect(formatClock(base)).toBe('18:40');
  });
  it('rejects nonsense', () => {
    expect(parseClock('25:00', base)).toBeNull();
    expect(parseClock('soon', base)).toBeNull();
  });
});
