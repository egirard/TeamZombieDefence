import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('030 - Research', () => {
  test('a seat starts with troopers and sentries alone and learns the archer when wave 2 brings it on offer', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Research',
      'A seat knows only troopers and sentries when the battle starts. Each wave after the first brings one more kind on offer: archers with wave 2, then ditch diggers, wall builders, net-throwers and flamethrowers. A seat learns a kind for coins (research is dear, so this seat starts with 30) from its research panel, which also says what each kind does; only then does its control appear at the seat. The battle goes on while the panel is open.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const panel = page.getByTestId('research-panel-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const learn = page.getByTestId('research-learn-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const archer = page.getByTestId('seat-recruit-archer-bottom-1');
    const tab = (kind: string) => page.getByTestId(`research-tab-${kind}-bottom-1`);

    // Research is dear: the seat starts with 30 coins, not the usual 10.
    await openTable(page, 1234, undefined, undefined, true, false, 30);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 20);

    await steps.step('sentries-alone', {
      description: 'The battle has started. The seat offers a trooper and a sentry and nothing else to post or build; beside it is the research control',
      verifications: [
        { spec: 'The trooper and sentry controls are there; the archer, net-thrower, flamethrower, ditch digger and wall builder controls are not', check: async () => {
          await expect(page.getByTestId('seat-recruit-trooper-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-recruit-sentry-bottom-1')).toBeVisible();
          for (const kind of ['archer', 'netter', 'flamer', 'ditcher']) await expect(page.getByTestId(`seat-recruit-${kind}-bottom-1`)).toHaveCount(0);
          await expect(page.getByTestId('seat-recruit-waller-bottom-1')).toHaveCount(0);
        } },
        { spec: 'The research control counts 2: the two improvements to the sentry that 30 coins can buy (scenario 032). No kind can be learned yet', check: async () => {
          await expect(research).toHaveAttribute('data-ready', '2');
          await expect(research).toHaveAttribute('aria-pressed', 'false');
          expect((await gameState(page)).research).toEqual([]);
        } }
      ]
    });

    await research.click();

    await steps.step('panel-opens', {
      description: 'The player taps the research control. A panel opens in front of the seat with a tab for each kind, on the sentry, the kind they have',
      verifications: [
        { spec: 'There are seven tabs: the trooper and the sentry are known, the other five wait for their waves', check: async () => {
          await expect(panel).toBeVisible();
          await expect(page.getByTestId(/^research-tab-.*-bottom-1$/)).toHaveCount(7);
          await expect(tab('trooper')).toHaveAttribute('data-state', 'known');
          await expect(tab('sentry')).toHaveAttribute('data-state', 'known');
          for (const kind of ['archer', 'ditcher', 'waller', 'netter', 'flamer']) await expect(tab(kind)).toHaveAttribute('data-state', 'wave');
        } },
        { spec: 'The panel names the sentry, gives his cost, health, blows and reach, and marks him known', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'sentry');
          await expect(detail).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText('Sentry');
          await expect(detail).toContainText('5 coins');
          await expect(detail).toContainText('Health');
          await expect(detail).toContainText('Blows');
          await expect(page.getByTestId('research-known-bottom-1')).toBeVisible();
        } },
        { spec: 'The battle has not stopped for the panel: it is still being played, at tick 20', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', paused: false, tick: 20 });
        } }
      ]
    });

    await tab('archer').click();

    await steps.step('archer-waits-for-wave-two', {
      description: 'The player taps the archer tab to read about what comes next',
      verifications: [
        { spec: 'The panel names the archer, lists what he does, and shows he is on offer from wave 2', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'archer');
          await expect(detail).toHaveAttribute('data-state', 'wave');
          await expect(detail).toContainText('Archer');
          await expect(detail).toContainText('Range');
          await expect(detail).toContainText('180');
          await expect(page.getByTestId('research-wave-bottom-1')).toHaveText('2');
          await expect(learn).toHaveCount(0);
        } },
        { spec: 'Nothing is offered to improve a kind the seat does not know', check: async () => {
          await expect(page.locator('[data-testid^="improvement-archer-"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 550);

    await steps.step('archer-on-offer', {
      description: 'Tick 570: the first zombie of wave 2 is out, and the general has cut one zombie down, so the purse holds 32. Where the wave stood on the archer tab there is now a control to learn him, for 30 coins',
      verifications: [
        { spec: 'Wave 2 is out and the purse holds 32 coins', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('2/7');
          await expect(purse).toHaveText('32');
        } },
        { spec: 'The research control shows 3 (the archer and two improvements to the sentry), and the archer tab is marked ready; the ditch digger still waits for wave 3', check: async () => {
          await expect(research).toHaveAttribute('data-ready', '3');
          await expect(research).toContainText('3');
          await expect(tab('archer')).toHaveAttribute('data-state', 'ready');
          await expect(tab('ditcher')).toHaveAttribute('data-state', 'wave');
        } },
        { spec: 'The learn control shows its price and can be used', check: async () => {
          await expect(learn).toContainText('30');
          await expect(learn).toHaveAttribute('aria-disabled', 'false');
        } },
        { spec: 'The seat still has no archer control', check: async () => {
          await expect(archer).toHaveCount(0);
        } }
      ]
    });

    await learn.click();

    await steps.step('archer-learned', {
      description: 'The player learns the archer. The coins are spent and the archer control appears at the seat',
      verifications: [
        { spec: 'The purse is down 30 coins, to 2, and the game records that the table knows the archer', check: async () => {
          await expect(purse).toHaveText('2');
          expect((await gameState(page)).research).toEqual(['archer']);
        } },
        { spec: 'The panel marks the archer known and now lists what would improve him; with 2 coins nothing can be had for now', check: async () => {
          await expect(tab('archer')).toHaveAttribute('data-state', 'known');
          await expect(detail).toHaveAttribute('data-state', 'known');
          await expect(page.locator('[data-testid^="improvement-archer-"]')).toHaveCount(3);
          await expect(research).toHaveAttribute('data-ready', '0');
        } },
        { spec: 'The seat has an archer control, for 8 coins; the purse is short of that for now', check: async () => {
          await expect(archer).toContainText('8');
          await expect(archer).toHaveAttribute('data-blocked', 'coins');
        } }
      ]
    });

    await research.click();
    await advance(page, 530);
    await archer.click();

    await steps.step('archer-posted', {
      description: 'The player closes the panel. By tick 1100 the general has earned 9 coins, and the player posts an archer beside them',
      verifications: [
        { spec: 'The panel is closed', check: async () => {
          await expect(panel).toHaveCount(0);
          await expect(research).toHaveAttribute('aria-pressed', 'false');
        } },
        { spec: 'An archer stands where the general is, and the purse is down to 1', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'archer', px: 620, py: 640 }]);
          await expect(page.getByTestId('defender-d1')).toHaveAttribute('data-kind', 'archer');
          await expect(purse).toHaveText('1');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
