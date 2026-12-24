import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';

beforeEach(resetSequence);

describe('headquarters', () => {
  it('has none before a seat is taken', () => {
    expect(reduce([created()]).hqs).toEqual([]);
  });
  it('rises at full health in front of a seat when it is taken', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'table:bottom-1' })]);
    expect(s.hqs).toEqual([{ seat: 'bottom-1', x: 223, y: 750, health: 20 }]);
  });
  it('is placed by the number of seats on its edge', () => {
    const s = reduce([created('ABCDE', { bottom: 2, top: 0, left: 0, right: 0 }), event('seat/taken', { seat: 'bottom-2', uid: 'a' })]);
    expect(s.hqs[0]).toMatchObject({ x: 1200, y: 750 });
  });
  it('is not raised twice when the same occupant takes the seat again', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'left-1', uid: 'a' }), event('seat/taken', { seat: 'left-1', uid: 'a', name: 'Ada' })]);
    expect(s.hqs).toHaveLength(1);
  });
  it('is not raised by a rejected seat', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'left-1', uid: 'a' }), event('seat/taken', { seat: 'left-1', uid: 'b' })]);
    expect(s.hqs).toHaveLength(1);
  });
});
