import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('047 - Archers never run out', () => {
  test('an archer shoots for as long as he stands, very slowly until the table has him practise', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Archers never run out',
      'An archer no longer has a quiver that empties: he shoots for as long as he stands at his post, and wears no ring for his supply. What he has instead is a slow hand. He looses one arrow every 45 ticks (4.5 seconds) where it was every 15, and the table makes him quicker by research: practice brings it to 30 ticks and mastery to 15. This battle begins with the second wave, so that the archer is on offer at once, and the seat starts with 110 coins.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const posted = page.getByTestId('defender-d1');
    const ring = page.getByTestId('supply-d1');
    const row = (id: string) => page.getByTestId(`improvement-${id}-bottom-1`);
    const buy = (id: string) => page.getByTestId(`improvement-buy-${id}-bottom-1`);

    await openTable(page, 1234, undefined, 2, true, false, 110, false, false, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 140);
    await research.click();
    await page.getByTestId('research-tab-archer-bottom-1').click();

    await steps.step('archer-on-offer', {
      description: 'Tick 140. The general has walked out to (620, 640) and the seat has opened its research panel at the archer, who can be learned for 30 coins',
      verifications: [
        { spec: 'The panel gives his health, that he shoots every 4.5 s, and his range of 180; it says nothing of arrows, since they have no end', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'archer');
          await expect(detail).toContainText(/Shoots every\s*4.5 s/);
          await expect(detail).toContainText(/Range\s*180/);
          await expect(detail).not.toContainText('Arrows');
        } },
        { spec: 'The purse holds 110 coins', check: async () => {
          await expect(purse).toHaveText('110');
        } }
      ]
    });

    await page.getByTestId('research-learn-bottom-1').click();
    await page.getByTestId('seat-recruit-archer-bottom-1').click();
    // The panel lies over the headquarters: it is closed while the general is sent home, so that the archer is seen at his post.
    await research.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await research.click();
    await page.getByTestId('research-tab-archer-bottom-1').click();
    await advance(page, 114);

    await steps.step('first-arrow', {
      description: 'The seat learns the archer, posts one where its general stands and sends the general home. At tick 209 he took aim at a shambler, and at tick 254, 45 ticks later, his first arrow has struck it',
      verifications: [
        { spec: 'Learning cost 30 coins and the archer 8: the purse holds 72', check: async () => {
          await expect(purse).toHaveText('72');
        } },
        { spec: 'Now that he is known the panel lists his improvements: practice (every 4.5 s to 3 s), longbows and mastery (every 4.5 s to 1.5 s); there are no full quivers and no quick draw', check: async () => {
          await expect(row('archer-practice')).toContainText(/Shoots every 4.5 s\s+3 s/);
          await expect(row('archer-longbows')).toContainText(/Range 180\s+240/);
          await expect(row('archer-mastery')).toContainText(/Shoots every 4.5 s\s+1.5 s/);
          await expect(row('archer-quivers')).toHaveCount(0);
          await expect(row('archer-quickdraw')).toHaveCount(0);
        } },
        { spec: 'The shambler he aims at has 1 health left of 2, and his next arrow is due at tick 299, another 45 ticks on', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(254);
          expect(s.defenders).toMatchObject([{ id: 'd1', kind: 'archer', px: 620, py: 640, quarry: 'z5', strikesAt: 299 }]);
          expect(s.zombies.find((z) => z.id === 'z5')).toMatchObject({ kind: 'shambler', health: 1 });
          await expect(posted).toHaveAttribute('data-aiming', 'true');
        } },
        { spec: 'The arrow took nothing from him: he wears no ring for a supply', check: async () => {
          expect((await gameState(page)).defenders[0].supply).toBe(1);
          await expect(ring).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 158);
    await buy('archer-practice').click();

    await steps.step('practice-bought', {
      description: 'Tick 412. His third and fourth arrows, at ticks 367 and 412, have brought a runner down. The seat buys practice for 25 coins',
      verifications: [
        { spec: 'One zombie is down for four arrows in 203 ticks; the runner\'s bounty of 3 made the purse 75, and practice leaves 50', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(412);
          expect(s.defeated).toBe(1);
          expect(s.research).toEqual(['archer', 'archer-practice']);
          await expect(purse).toHaveText('50');
        } },
        { spec: 'The panel marks practice bought and now says the archer shoots every 3 s', check: async () => {
          await expect(row('archer-practice')).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText(/Shoots every\s*3 s/);
        } }
      ]
    });

    await advance(page, 105);

    await steps.step('shoots-every-30', {
      description: 'Tick 517. The arrow he was already drawing flew at tick 457; the next two, at ticks 487 and 517, came 30 ticks apart, and two shamblers are down',
      verifications: [
        { spec: 'Three zombies are down and the purse holds 54', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(517);
          expect(s.defeated).toBe(3);
          await expect(purse).toHaveText('54');
        } },
        { spec: 'He is still at his post with nothing taken from him', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', x: 620, y: 640, supply: 1, health: 2 }]);
          await expect(ring).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 123);
    await buy('archer-mastery').click();
    await advance(page, 385);

    await steps.step('twenty-first-arrow', {
      description: 'At tick 640 the seat bought mastery for 40 coins. This is tick 1025: the archer has just loosed his twenty-first arrow, one more than a quiver used to hold, and stands where he was posted',
      verifications: [
        { spec: 'Ten zombies are down, each of 2 health, and an eleventh was struck once and got away: 21 arrows', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(1025);
          expect(s.defeated).toBe(10);
          expect(s.zombies.find((z) => z.id === 'z15')).toMatchObject({ health: 1 });
          expect(s.zombies.filter((z) => z.health < 2)).toHaveLength(1);
        } },
        { spec: 'With mastery he shoots every 1.5 s: the panel says so, and his last two arrows flew at ticks 1010 and 1025', check: async () => {
          await expect(row('archer-mastery')).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText(/Shoots every\s*1.5 s/);
          expect((await gameState(page)).research).toEqual(['archer', 'archer-practice', 'archer-mastery']);
        } },
        { spec: 'The archer is on the field, unhurt, and still wears no ring', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'archer', x: 620, y: 640, supply: 1, health: 2 }]);
          await expect(posted).toBeVisible();
          await expect(ring).toHaveCount(0);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
