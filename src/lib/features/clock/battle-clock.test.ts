import { describe, expect, it } from 'vitest';
import { BattleClock } from './battle-clock';

describe('BattleClock', () => {
  it('counts one tick per 100 ms from where it was first read', () => {
    const c = new BattleClock();
    expect(c.read(5000, 0)).toBe(0);
    expect(c.read(5099, 0)).toBe(0);
    expect(c.read(5100, 0)).toBe(1);
    expect(c.read(5990, 0)).toBe(9);
  });
  it('resumes from the recorded tick after a reload', () => {
    const c = new BattleClock();
    expect(c.read(100, 350)).toBe(350);
    expect(c.read(600, 350)).toBe(355);
  });
  it('keeps counting when its own heartbeat is recorded', () => {
    const c = new BattleClock();
    c.read(0, 0);
    expect(c.read(900, 0)).toBe(9);
    expect(c.read(950, 9)).toBe(9);
    expect(c.read(1000, 9)).toBe(10);
  });
  it('pauses across a silence of more than a second instead of fast-forwarding', () => {
    const c = new BattleClock();
    c.read(0, 0);
    expect(c.read(500, 0)).toBe(5);
    expect(c.read(60_000, 0)).toBe(5);
    expect(c.read(60_300, 0)).toBe(8);
  });
  it('jumps forward when the record is ahead of it', () => {
    const c = new BattleClock();
    c.read(0, 0);
    expect(c.read(100, 200)).toBe(200);
    expect(c.read(300, 200)).toBe(202);
  });
});
