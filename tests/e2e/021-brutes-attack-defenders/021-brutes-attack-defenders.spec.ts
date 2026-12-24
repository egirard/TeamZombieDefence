import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('021 - Brutes attack defenders', () => {
  test('a swordsman cuts one brute down, is hurt doing it, and falls to the next', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Brutes attack defenders',
      'Tier 4. Where the lower tiers run from a defender, a brute (rust-coloured and big; 10 health, worth 6 coins) walks up to the nearest one it notices within 140 units and strikes him every 20 ticks. Defenders now have health: a swordsman 4, a flamethrower 3, an archer or a net-thrower 2. One who has been hurt wears a red ring showing what is left; at nothing he is gone for good. Brutes are every fourth zombie of the fourth wave, which this battle begins with. A full battle now has seven waves.'
    );

    const swordsman = page.getByTestId('defender-d1');
    const wounds = page.getByTestId('wounds-d1');
    const brute = page.getByTestId('zombie-z4');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const health = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id)?.health;

    await openTable(page, 1234, undefined, 4);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 560, 520, 122);
    await page.getByTestId('seat-recruit-swordsman-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 29);

    await steps.step('brute-comes-for-the-swordsman', {
      description: 'A battle begun at the fourth wave of seven. The player posted a swordsman at (560, 520) at tick 122. At tick 151 the first brute has noticed him and, unlike the others, is walking towards him',
      verifications: [
        { spec: 'The seat shows wave 4 of 7', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('4/7');
        } },
        { spec: 'The fourth zombie out is a brute with 10 health, and it is approaching', check: async () => {
          await expect(brute).toHaveAttribute('data-kind', 'brute');
          await expect(brute).toHaveAttribute('data-mood', 'approach');
          expect(await health('z4')).toBe(10);
        } },
        { spec: 'The swordsman is unhurt (4 health, no ring) and has gone out to meet it', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ id: 'd1', health: 4, quarry: 'z4' });
          await expect(wounds).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 49);

    await steps.step('swordsman-hurt', {
      description: 'At tick 200 they have been fighting for 20 ticks. The swordsman has landed three blows; the brute now lands its first',
      verifications: [
        { spec: 'The swordsman has 3 health of 4 and wears a red ring three-quarters full', check: async () => {
          expect((await gameState(page)).defenders[0].health).toBe(3);
          await expect(wounds).toBeVisible();
          await expect(wounds).toHaveAttribute('data-health', '3');
        } },
        { spec: 'The brute has 7 health left and is attacking', check: async () => {
          expect(await health('z4')).toBe(7);
          await expect(brute).toHaveAttribute('data-mood', 'attack');
        } }
      ]
    });

    await advance(page, 32);

    await steps.step('brute-cut-down', {
      description: 'At tick 232 the swordsman lands his tenth blow and the brute is down. It had struck him a second time',
      verifications: [
        { spec: 'The brute is gone and its bounty of 6 coins is in the purse: 5 + 6 = 11', check: async () => {
          await expect(brute).toHaveCount(0);
          await expect(purse).toHaveText('11');
        } },
        { spec: 'The swordsman has 2 health left', check: async () => {
          await expect(wounds).toHaveAttribute('data-health', '2');
        } }
      ]
    });

    await advance(page, 293);

    await steps.step('second-brute', {
      description: 'His wounds do not heal. At tick 525 another brute, z20, is on him and has struck once; a third, z16, is coming',
      verifications: [
        { spec: 'The swordsman has 1 health left', check: async () => {
          await expect(wounds).toHaveAttribute('data-health', '1');
        } },
        { spec: 'Brute z20 is attacking with 7 health left; brute z16 is approaching', check: async () => {
          await expect(page.getByTestId('zombie-z20')).toHaveAttribute('data-mood', 'attack');
          expect(await health('z20')).toBe(7);
          await expect(page.getByTestId('zombie-z16')).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('swordsman-falls', {
      description: 'At tick 545 the brute strikes again and the swordsman is gone',
      verifications: [
        { spec: 'No defender is left on the field', check: async () => {
          await expect(swordsman).toHaveCount(0);
          await expect(wounds).toHaveCount(0);
          expect((await gameState(page)).defenders).toEqual([]);
        } },
        { spec: 'Brute z20 survives with 3 health', check: async () => {
          expect(await health('z20')).toBe(3);
        } }
      ]
    });

    await page.getByTestId('seat-recruit-swordsman-bottom-1').click();

    await steps.step('another-recruited', {
      description: 'The player recruits another swordsman beside the headquarters, where the general has been waiting',
      verifications: [
        { spec: 'He is the second defender recruited, d2, unhurt, at the general\'s side', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd2', kind: 'swordsman', health: 4, px: 223, py: 660 }]);
          await expect(page.getByTestId('defender-d2')).toBeVisible();
        } },
        { spec: 'The purse, 13 after a second kill, is now 8', check: async () => {
          await expect(purse).toHaveText('8');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
