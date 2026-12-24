import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('019 - Flamethrowers', () => {
  test('a player saves up for a flamethrower, who burns every zombie in his cone', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Flamethrowers',
      'The fourth defender and the dearest: 12 coins, more than a purse starts with. A flamethrower never leaves his post. He turns to the nearest zombie within 110 units and, every 8 ticks, burns every zombie in a cone 30 degrees either side of it for 1 damage each. His reach is short, so a zombie that walks into it is usually dead before it has run out again.'
    );

    const control = page.getByTestId('seat-recruit-flamer-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const tally = page.getByTestId('seat-tally-bottom-1');
    const flamer = page.getByTestId('defender-d1');
    const flame = page.getByTestId('flame-d1');
    const post = { x: 620, y: 260 };
    const fromPost = (z: { x: number; y: number }) => Math.hypot(z.x - post.x, z.y - post.y);

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await expect(control).toHaveAttribute('data-blocked', 'coins');
    await sendGeneral(page, 'bottom-1', 700, 520, 187);

    await steps.step('flamethrower-in-reach-of-the-purse', {
      description: 'The seat offers a flamethrower for 12 coins, which a purse of 10 could not pay. At tick 187 the general has cut down a first zombie by the hole',
      verifications: [
        { spec: 'The bounty has brought the purse to 12', check: async () => {
          await expect(purse).toHaveText('12');
          await expect(tally).toHaveText('1');
        } },
        { spec: 'The flamethrower control shows its price and is no longer short of coins; it is barred only by the hole, which the general stands too close to', check: async () => {
          await expect(control).toContainText('12');
          await expect(control).toHaveAttribute('data-blocked', 'hole');
        } }
      ]
    });

    await sendGeneral(page, 'bottom-1', post.x, post.y, 91);
    await control.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await steps.step('flamethrower-posted', {
      description: 'The general walks out of the ring to (620, 260); at tick 278 the player posts a flamethrower there and sends the general home',
      verifications: [
        { spec: 'A flamethrower stands where the general stood, with the circle of his reach (110 units) around him', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'flamer', px: 620, py: 260 }]);
          await expect(flamer).toHaveAttribute('data-kind', 'flamer');
          await expect(page.getByTestId('range-d1')).toHaveAttribute('r', '110');
        } },
        { spec: 'He cost 12 coins: the purse is empty', check: async () => {
          await expect(purse).toHaveText('0');
        } },
        { spec: 'No flame yet: he has not turned to a zombie', check: async () => {
          await expect(flamer).toHaveAttribute('data-burning', 'false');
          await expect(flame).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 8);

    await steps.step('flame-on-a-zombie', {
      description: 'At tick 286 he has turned to zombie z1, which the general had wounded and which is running from him, and the flame is on it',
      verifications: [
        { spec: 'A cone of flame runs from the flamethrower towards zombie z1; the next burn is due at tick 287', check: async () => {
          await expect(flamer).toHaveAttribute('data-burning', 'true');
          await expect(flame).toBeVisible();
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: 'z1', strikesAt: 287 });
        } },
        { spec: 'Zombie z1 has 1 health left and is inside his reach', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z1')!;
          expect(z.health).toBe(1);
          expect(fromPost(z)).toBeLessThan(110);
        } }
      ]
    });

    await advance(page, 1);
    await expect(page.getByTestId('zombie-z1')).toHaveCount(0);
    await advance(page, 133);

    await steps.step('two-in-the-flame', {
      description: 'Zombie z1 burned at tick 287. At tick 420 two more have wandered into his reach, one behind the other, and both are in the cone',
      verifications: [
        { spec: 'The tally is 2 and the bounty is in the purse', check: async () => {
          await expect(tally).toHaveText('2');
          await expect(purse).toHaveText('2');
        } },
        { spec: 'He has turned to zombie z5, already burned once (1 health); zombie z8 behind it is unhurt (2 health); both are within 110 units of his post', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ quarry: 'z5', strikesAt: 421 });
          const z5 = s.zombies.find((x) => x.id === 'z5')!;
          const z8 = s.zombies.find((x) => x.id === 'z8')!;
          expect([z5.health, z8.health]).toEqual([1, 2]);
          expect(fromPost(z5)).toBeLessThan(110);
          expect(fromPost(z8)).toBeLessThan(110);
        } }
      ]
    });

    await advance(page, 1);

    await steps.step('both-burned-at-once', {
      description: 'At tick 421 the flame burns everything in the cone: zombie z5 is destroyed and zombie z8 is hurt by the same burst',
      verifications: [
        { spec: 'Zombie z5 is gone and the tally is 3', check: async () => {
          await expect(page.getByTestId('zombie-z5')).toHaveCount(0);
          await expect(tally).toHaveText('3');
        } },
        { spec: 'Zombie z8 has 1 health left', check: async () => {
          expect((await gameState(page)).zombies.find((x) => x.id === 'z8')!.health).toBe(1);
        } }
      ]
    });

    await advance(page, 9);

    await steps.step('reach-cleared', {
      description: 'At tick 430 the second zombie has burned too and the flame is out',
      verifications: [
        { spec: 'Zombie z8 is gone: tally 4, purse 6', check: async () => {
          await expect(page.getByTestId('zombie-z8')).toHaveCount(0);
          await expect(tally).toHaveText('4');
          await expect(purse).toHaveText('6');
        } },
        { spec: 'The flamethrower has nothing in reach, has not left his post, and shows no flame', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: null, strikesAt: 0, x: 620, y: 260 });
          await expect(flame).toHaveCount(0);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
