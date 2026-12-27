import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('032 - Improve the defenders', () => {
  test('a seat buys longbows and full quivers for its archers, and the archer on the field has them at once', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Improve the defenders',
      'Once a seat knows a kind of defender, its research panel offers improvements to it for coins: more health, a larger supply, harder or faster blows, longer range. Each changes one of the kind\'s properties, and the panel says from what to what. Research is dear, so the seat starts this battle with 67 coins. An improvement holds at once for defenders already on the field as well as for those posted later.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const range = page.getByTestId('range-d1');
    const row = (id: string) => page.getByTestId(`improvement-${id}-bottom-1`);
    const buy = (id: string) => page.getByTestId(`improvement-buy-${id}-bottom-1`);

    // As in scenario 030, with 67 coins to start with: the general stands at (620, 640), the archer is learned when wave 2 brings him, and one is posted at tick 1100.
    await openTable(page, 1234, undefined, undefined, true, false, 67);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 570);
    await research.click();
    await page.getByTestId('research-tab-archer-bottom-1').click();
    await page.getByTestId('research-learn-bottom-1').click();
    await advance(page, 530);
    await page.getByTestId('seat-recruit-archer-bottom-1').click();
    await advance(page, 125);

    await steps.step('improvements-on-offer', {
      description: 'Tick 1225. The seat has learned the archer and posted one, who has shot 8 of his 20 arrows; the purse holds 47. The archer tab of the panel lists three improvements',
      verifications: [
        { spec: 'Full quivers (arrows 20 to 35) for 25, longbows (range 180 to 240) for 30 and quick draw (every 1.5 s to 1 s) for 35: the purse of 47 can buy any one of them', check: async () => {
          await expect(purse).toHaveText('47');
          await expect(row('archer-quivers')).toHaveAttribute('data-state', 'ready');
          await expect(row('archer-quivers')).toContainText(/Arrows 20\s+35/);
          await expect(row('archer-longbows')).toHaveAttribute('data-state', 'ready');
          await expect(row('archer-longbows')).toContainText(/Range 180\s+240/);
          await expect(buy('archer-longbows')).toContainText('30');
          await expect(row('archer-quickdraw')).toHaveAttribute('data-state', 'ready');
          await expect(buy('archer-quickdraw')).toContainText('35');
          await expect(row('archer-quickdraw')).toContainText(/Shoots every 1.5 s\s+1 s/);
        } },
        { spec: 'The archer on the field shoots 180 units, and has 12 arrows left', check: async () => {
          await expect(range).toHaveAttribute('r', '180');
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'archer', supply: 12 }]);
        } }
      ]
    });

    await buy('archer-longbows').click();

    await steps.step('longbows-bought', {
      description: 'The player buys longbows. The circle of the archer\'s range grows on the field at once',
      verifications: [
        { spec: 'The purse is down 30 coins, to 17, and the game records the improvement for the table', check: async () => {
          await expect(purse).toHaveText('17');
          expect((await gameState(page)).research).toEqual(['archer', 'archer-longbows']);
        } },
        { spec: 'The panel marks longbows bought and now gives the archer\'s range as 240; neither of the others can be afforded as well', check: async () => {
          await expect(row('archer-longbows')).toHaveAttribute('data-state', 'known');
          await expect(row('archer-quivers')).toHaveAttribute('data-state', 'coins');
          await expect(row('archer-quickdraw')).toHaveAttribute('data-state', 'coins');
          await expect(buy('archer-longbows')).toHaveCount(0);
          await expect(detail).toContainText('240');
        } },
        { spec: 'The range drawn around the archer already posted is 240 units', check: async () => {
          await expect(range).toHaveAttribute('r', '240');
        } }
      ]
    });

    await advance(page, 5);

    await steps.step('shoots-further', {
      description: 'Tick 1230: the archer is aiming at a zombie he could not have reached before',
      verifications: [
        { spec: 'His mark is more than 180 and no more than 240 units from his post', check: async () => {
          const s = await gameState(page);
          const mark = s.zombies.find((z) => z.id === s.defenders[0].quarry)!;
          const distance = Math.hypot(mark.x - s.defenders[0].px, mark.y - s.defenders[0].py);
          expect(distance).toBeGreaterThan(180);
          expect(distance).toBeLessThanOrEqual(240);
          await expect(page.getByTestId('aim-d1')).toBeVisible();
        } }
      ]
    });

    await advance(page, 135);

    await steps.step('running-low', {
      description: 'Tick 1365: the longbows have brought down four more zombies. The purse holds 26, and the archer is down to 4 arrows',
      verifications: [
        { spec: 'The archer has 4 arrows left and the purse 26 coins', check: async () => {
          expect((await gameState(page)).defenders[0].supply).toBe(4);
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '4');
          await expect(purse).toHaveText('26');
        } },
        { spec: 'Full quivers can be bought again', check: async () => {
          await expect(row('archer-quivers')).toHaveAttribute('data-state', 'ready');
        } }
      ]
    });

    await buy('archer-quivers').click();

    await steps.step('quivers-filled', {
      description: 'The player buys full quivers. The 15 arrows a quiver gains are added to what the archer on the field has left, and his ring fills out',
      verifications: [
        { spec: 'The archer has 19 arrows of 35, and the purse 1 coin', check: async () => {
          expect((await gameState(page)).defenders[0].supply).toBe(19);
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '19');
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('aria-label', 'Supply 19 of 35');
          await expect(purse).toHaveText('1');
        } },
        { spec: 'The panel marks both improvements bought and gives the archer 35 arrows', check: async () => {
          await expect(row('archer-quivers')).toHaveAttribute('data-state', 'known');
          await expect(row('archer-longbows')).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText('35');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
