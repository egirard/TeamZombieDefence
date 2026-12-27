import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('036 - Research is shared', () => {
  test('one seat pays to learn the archer and another to improve him, and both seats have both', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Research is shared',
      'What one seat learns or improves, the whole table has: any seat may pay, from its own purse, and every seat can then post the kind, with every improvement bought for it. Research is dear (a kind costs 30 to 75 coins, an improvement 25 to 35), so a table does well to decide who buys what. Here two seats start a battle at wave 2 with 60 coins each.'
    );

    const research = (seat: string) => page.getByTestId(`seat-research-${seat}`);
    const purse = (seat: string) => page.getByTestId(`seat-purse-${seat}`);
    const archer = (seat: string) => page.getByTestId(`seat-recruit-archer-${seat}`);
    const tab = (kind: string, seat: string) => page.getByTestId(`research-tab-${kind}-${seat}`);
    const row = (id: string, seat: string) => page.getByTestId(`improvement-${id}-${seat}`);

    await openTable(page, 1234, undefined, 2, true, false, 60);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-join-top-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 5);
    await research('bottom-1').click();
    await tab('archer', 'bottom-1').click();

    await steps.step('archer-on-offer', {
      description: 'Two seats are in a battle begun at wave 2, with 60 coins each. Neither can post an archer yet. The bottom player has opened research on the archer, who can be learned for 30 coins',
      verifications: [
        { spec: 'Neither seat has an archer control, and the table has learned nothing', check: async () => {
          await expect(archer('bottom-1')).toHaveCount(0);
          await expect(archer('top-1')).toHaveCount(0);
          expect((await gameState(page)).research).toEqual([]);
        } },
        { spec: 'The archer costs 30 coins to learn, three times the purse a seat usually starts with', check: async () => {
          await expect(page.getByTestId('research-learn-bottom-1')).toContainText('30');
          await expect(page.getByTestId('research-learn-bottom-1')).toHaveAttribute('aria-disabled', 'false');
        } }
      ]
    });

    await page.getByTestId('research-learn-bottom-1').click();

    await steps.step('learned-for-the-table', {
      description: 'The bottom player learns the archer. Only their purse pays, and both seats get the archer control',
      verifications: [
        { spec: 'The bottom purse is down to 30; the top purse still holds 60', check: async () => {
          await expect(purse('bottom-1')).toHaveText('30');
          await expect(purse('top-1')).toHaveText('60');
        } },
        { spec: 'Both seats have an archer control', check: async () => {
          await expect(archer('bottom-1')).toBeVisible();
          await expect(archer('top-1')).toBeVisible();
        } },
        { spec: 'The game records one archer learned, for the table and not for a seat', check: async () => {
          expect((await gameState(page)).research).toEqual(['archer']);
        } }
      ]
    });

    await archer('bottom-1').click();
    await archer('top-1').click();
    await research('top-1').click();
    await tab('archer', 'top-1').click();

    await steps.step('each-posts-an-archer', {
      description: 'Each player posts an archer by their general. The top player, who paid nothing for the archer, opens research and finds him known, with his improvements on offer',
      verifications: [
        { spec: 'There are two archers, one for each seat, each shooting 180 units', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', seat: 'bottom-1', kind: 'archer' }, { id: 'd2', seat: 'top-1', kind: 'archer' }]);
          await expect(page.getByTestId('range-d1')).toHaveAttribute('r', '180');
          await expect(page.getByTestId('range-d2')).toHaveAttribute('r', '180');
        } },
        { spec: 'The top seat\'s panel marks the archer known and offers longbows for 30 coins', check: async () => {
          await expect(tab('archer', 'top-1')).toHaveAttribute('data-state', 'known');
          await expect(row('archer-longbows', 'top-1')).toHaveAttribute('data-state', 'ready');
          await expect(page.getByTestId('improvement-buy-archer-longbows-top-1')).toContainText('30');
        } },
        { spec: 'The purses hold 22 (bottom) and 52 (top)', check: async () => {
          await expect(purse('bottom-1')).toHaveText('22');
          await expect(purse('top-1')).toHaveText('52');
        } }
      ]
    });

    await page.getByTestId('improvement-buy-archer-longbows-top-1').click();

    await steps.step('improved-for-the-table', {
      description: 'The top player buys longbows. Both archers shoot further at once, the bottom seat\'s as well as the top\'s, and the bottom seat\'s panel shows longbows as bought',
      verifications: [
        { spec: 'The top purse is down to 22; the bottom purse is unchanged', check: async () => {
          await expect(purse('top-1')).toHaveText('22');
          await expect(purse('bottom-1')).toHaveText('22');
        } },
        { spec: 'The range drawn around each archer is 240 units', check: async () => {
          await expect(page.getByTestId('range-d1')).toHaveAttribute('r', '240');
          await expect(page.getByTestId('range-d2')).toHaveAttribute('r', '240');
        } },
        { spec: 'The bottom seat\'s panel, still open on the archer, marks longbows bought and offers nothing to buy them with', check: async () => {
          await expect(row('archer-longbows', 'bottom-1')).toHaveAttribute('data-state', 'known');
          await expect(page.getByTestId('improvement-buy-archer-longbows-bottom-1')).toHaveCount(0);
        } },
        { spec: 'The game records the archer and longbows for the table, and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.research).toEqual(['archer', 'archer-longbows']);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
