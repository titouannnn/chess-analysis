import { expect, openDemo, test } from './support';

test('aucune page ne déborde en largeur', async ({ page }) => {
  await openDemo(page);
  for (const path of ['/', '/tableau-de-bord', '/parties', '/ouvertures', '/ouvertures/italian_game', '/analyse', '/puzzles', '/labo']) {
    await page.goto(path);
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test('la barre de navigation mène à chaque page', async ({ page }) => {
  await openDemo(page);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  for (const [label, heading] of [['Parties', 'Parties'], ['Ouvertures', 'Ouvertures'], ['Analyse', 'Échiquier libre'], ['Labo', 'Labo'], ['Bilan', 'Démonstration']]) {
    await nav.getByRole('link', { name: label }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
});
