import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('049 - Archers show their shots', () => {
  test('a ring about an archer fills as he reloads, and a red dot flies along his line of aim when he shoots', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Archers show their shots',
      'An archer tells the table what he is doing. While he has a zombie in range a pale ring about him fills from the top: it is his reload, 45 ticks long until the table has him practise, and when it closes he shoots. The arrow is a red dot that flies along the dotted line of his aim for three ticks, to where it struck. With no zombie in range he wears no ring. This battle begins with the second wave, so that the archer is on offer at once, and the seat starts with 110 coins.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const posted = page.getByTestId('defender-d1');
    const ring = page.getByTestId('reload-d1');
    const aim = page.getByTestId('aim-d1');
    const dot = page.getByTestId('arrow-d1');
    /** Where the dot is drawn when the arrow is `quarters` of four along its way. */
    const along = async (quarters: number) => {
      const d = (await gameState(page)).defenders[0];
      const at = (from: number, to: number) => (from + ((to - from) * quarters) / 4).toFixed(1);
      return `translate(${at(d.x, d.shot!.x)}px, ${at(d.y, d.shot!.y)}px)`;
    };

    await openTable(page, 1234, undefined, 2, true, false, 110, false, false, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 140);
    await research.click();
    await page.getByTestId('research-tab-archer-bottom-1').click();
    await page.getByTestId('research-learn-bottom-1').click();
    await page.getByTestId('seat-recruit-archer-bottom-1').click();
    await research.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 60);

    await steps.step('nothing-in-range', {
      description: 'Tick 200. The seat has learned the archer, posted one at (620, 640) and sent its general home. No zombie is within his 180 units',
      verifications: [
        { spec: 'He aims at nothing: there is no line of aim, no ring about him and no arrow in the air', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(200);
          expect(s.defenders).toMatchObject([{ id: 'd1', kind: 'archer', quarry: null, strikesAt: 0 }]);
          await expect(posted).toHaveAttribute('data-aiming', 'false');
          await expect(aim).toHaveCount(0);
          await expect(ring).toHaveCount(0);
          await expect(dot).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 9);
    await expect(ring).toHaveAttribute('data-reloaded', '0.00');
    await advance(page, 22);

    await steps.step('half-reloaded', {
      description: 'At tick 209 a shambler came into range; he took aim and the ring appeared, empty. This is tick 231, 22 ticks of his 45 on',
      verifications: [
        { spec: 'His arrow is due at tick 254 and the ring is all but half full', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(231);
          expect(s.defenders).toMatchObject([{ quarry: 'z5', strikesAt: 254 }]);
          await expect(ring).toHaveAttribute('data-reloaded', '0.49');
          await expect(ring).toHaveAttribute('aria-label', 'Reloading: 49%');
        } },
        { spec: 'The dotted line runs from him to the shambler, and no arrow has flown', check: async () => {
          await expect(aim).toHaveCount(1);
          await expect(dot).toHaveCount(0);
          expect((await gameState(page)).defenders[0].shot).toBeUndefined();
        } }
      ]
    });

    await advance(page, 22);
    await expect(ring).toHaveAttribute('data-reloaded', '0.98');
    await advance(page, 1);

    await steps.step('arrow-loosed', {
      description: 'Tick 254. The ring closed at tick 253 and the arrow has flown: the shambler is struck, and a red dot is a quarter of the way along the line',
      verifications: [
        { spec: 'The shambler has 1 health left of 2, the tick the arrow was loosed', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(254);
          expect(s.zombies.find((z) => z.id === 'z5')).toMatchObject({ kind: 'shambler', health: 1 });
        } },
        { spec: 'He remembers the shot, loosed at tick 254 at where the shambler stood, and the dot is a quarter of the way there', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((z) => z.id === 'z5')!;
          const shot = s.defenders[0].shot!;
          expect(shot.at).toBe(254);
          // The shambler has taken this tick's step since: it is no more than its 1.2 units from where it was struck.
          expect(Math.hypot(z.x - shot.x, z.y - shot.y)).toBeLessThanOrEqual(1.2 + 1e-9);
          await expect(dot).toHaveCount(1);
          expect(await dot.getAttribute('style')).toContain(await along(1));
        } },
        { spec: 'He is reloading again: the ring is empty and the next arrow due at tick 299', check: async () => {
          expect((await gameState(page)).defenders[0].strikesAt).toBe(299);
          await expect(ring).toHaveAttribute('data-reloaded', '0.00');
        } }
      ]
    });

    await advance(page, 2);

    await steps.step('arrow-in-flight', {
      description: 'Tick 256, the third and last tick of the arrow\'s flight. The dot is three quarters of the way to where the shambler was struck',
      verifications: [
        { spec: 'The dot has moved on along the line, towards where the arrow struck and not after the shambler, which has walked on', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(256);
          expect(s.defenders[0].shot!.at).toBe(254);
          await expect(dot).toHaveCount(1);
          expect(await dot.getAttribute('style')).toContain(await along(3));
        } },
        { spec: 'The ring has begun to fill again: 2 ticks of 45', check: async () => {
          await expect(ring).toHaveAttribute('data-reloaded', '0.04');
        } }
      ]
    });

    await advance(page, 1);

    await steps.step('arrow-landed', {
      description: 'Tick 257. The arrow has landed and the dot is gone; the archer still aims at the shambler and reloads',
      verifications: [
        { spec: 'There is no dot; the line of aim and the ring are still there', check: async () => {
          expect((await gameState(page)).tick).toBe(257);
          await expect(dot).toHaveCount(0);
          await expect(aim).toHaveCount(1);
          await expect(ring).toHaveAttribute('data-reloaded', '0.07');
        } },
        { spec: 'The arrow struck once only: the shambler still has 1 health', check: async () => {
          expect((await gameState(page)).zombies.find((z) => z.id === 'z5')).toMatchObject({ health: 1 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
