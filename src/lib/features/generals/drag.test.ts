import { describe, expect, it } from 'vitest';
import { DRAG_FROM, dragAim } from './drag';
import { GENERAL } from './rules';

describe('dragAim', () => {
  const general = { x: 223, y: 660 };
  it('is nothing while the touch is still on the general or their ring', () => {
    expect(DRAG_FROM).toBe(GENERAL.radius + 9);
    expect(dragAim(general, { x: 223, y: 660 })).toBeNull();
    expect(dragAim(general, { x: 223 + DRAG_FROM, y: 660 })).toBeNull();
  });
  it('is the point under the touch, in whole units, once it has left them', () => {
    expect(dragAim(general, { x: 223 + DRAG_FROM + 1, y: 660 })).toEqual({ x: 223 + DRAG_FROM + 1, y: 660 });
    expect(dragAim(general, { x: 522.6, y: 499.5 })).toEqual({ x: 523, y: 500 });
  });
});
