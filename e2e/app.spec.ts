import { expect, move, openDemo, test } from './support';

test.describe('import', () => {
  test('Chess.com : importe, affiche, puis rouvre sans réseau', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Pseudo').fill('titouannnnnn');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/tableau-de-bord/);
    await expect(page.getByText('23 parties sur 23')).toBeVisible();
    await expect(page.locator('ca-line-chart svg').first()).toBeVisible();

    await page.unrouteAll();
    await page.route(/chess\.com|lichess/, (r) => r.abort());
    await page.reload();
    await expect(page.getByText('23 parties sur 23')).toBeVisible();
  });

  test('Lichess : importe le flux de parties', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Lichess' }).click();
    await page.getByLabel('Pseudo').fill('joueurtest');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'JoueurTest' })).toBeVisible();
    await expect(page.getByText('60 parties sur 60')).toBeVisible();
  });

  test('reconnaît une adresse de profil collée', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Pseudo').fill('https://lichess.org/@/JoueurTest');
    await expect(page.getByLabel('Pseudo')).toHaveValue('JoueurTest');
    await expect(page.getByRole('button', { name: 'Lichess' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('explique un pseudo introuvable ou invalide', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Pseudo').fill('inconnu');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Aucun joueur « inconnu » sur Chess.com');
    await page.getByLabel('Pseudo').fill('a b');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('ne contient que');
  });

  test('les anciennes adresses mènent toujours au bon endroit', async ({ page }) => {
    await page.goto('/stats-elo?pseudo=titouannnnnn&platform=chess.com');
    await expect(page.getByText('23 parties sur 23')).toBeVisible();
    await page.goto('/chessboard');
    await expect(page).toHaveURL(/\/analyse$/);
  });
});

test('les filtres s’appliquent partout', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Noirs', exact: true }).click();
  const count = await page.locator('.page-head p').textContent();
  expect(count).not.toContain('400 parties sur');
  await page.getByRole('link', { name: 'Parties', exact: true }).click();
  await expect(page.locator('.tools p')).toHaveText(count!.split(' sur')[0]);
  await page.getByRole('searchbox').fill('sicilienne');
  await expect(page.locator('tbody tr').first()).toContainText('Défense sicilienne');
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('Aucune partie ne correspond')).toBeVisible();
});

test('explorateur d’ouvertures : l’échiquier et le tableau restent d’accord', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Ouvertures', exact: true }).click();
  await move(page, 'e2', 'e4');
  await expect(page.locator('.crumbs')).toContainText('1. e4');
  await page.getByRole('button', { name: 'c5', exact: true }).click();
  await expect(page.locator('#position')).toHaveText('Défense sicilienne');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.crumbs')).not.toContainText('c5');
  await page.getByRole('button', { name: 'Partie italienne' }).click();
  await expect(page.locator('#position')).toContainText('Partie italienne');
});

test.describe('analyse', () => {
  test('analyse une partie, situe les erreurs et permet de les rejouer', async ({ page }) => {
    await openDemo(page);
    await page.locator('.recent a').nth(2).click();
    await page.getByRole('group', { name: "Niveau d'analyse" }).getByRole('button', { name: 'Rapide' }).click();
    await page.getByRole('button', { name: 'Analyser la partie' }).click();
    await expect(page.getByRole('rowheader', { name: 'Précision', exact: true })).toBeVisible({ timeout: 40_000 });
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.mv.active')).toHaveText(/^\s*d4/);

    await page.locator('.report .actions button:enabled').first().click();
    await expect(page.getByRole('heading', { name: 'Rejouer les erreurs' })).toBeVisible();
    await page.getByRole('button', { name: 'Voir la solution' }).click();
    await expect(page.getByText('Il fallait jouer')).toBeVisible();
    await page.getByRole('button', { name: 'Quitter' }).click();

    // Le rapport est conservé.
    await page.reload();
    await expect(page.getByRole('rowheader', { name: 'Précision', exact: true })).toBeVisible();
  });

  test('importe un PGN avec variantes et signale les textes illisibles', async ({ page }) => {
    await page.goto('/analyse');
    await page.getByLabel('Collez un PGN').fill('1. e4 e5 2. Ke3');
    await page.getByRole('button', { name: 'Charger et analyser' }).click();
    await expect(page.getByRole('alert')).toContainText('Coup illisible : « Ke3 »');
    await page.getByLabel('Collez un PGN').fill('[White "Morphy"]\n\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');
    await page.getByRole('button', { name: 'Charger et analyser' }).click();
    await expect(page.getByText('Morphy')).toBeVisible();
    await expect(page.locator('.variation')).toContainText('1… c5');
    await page.locator('.variation button').first().click();
    await page.getByRole('button', { name: 'Supprimer la variante' }).click();
    await expect(page.locator('.variation')).toHaveCount(0);
  });

  test('jouer un autre coup crée une variante', async ({ page }) => {
    await page.goto('/analyse?coups=e4 e5');
    await expect(page.locator('.mv.active')).toHaveText(/e5/);
    await page.keyboard.press('ArrowLeft');
    await move(page, 'c7', 'c5');
    await expect(page.locator('.variation')).toContainText('1… c5');
  });

  test('demande la pièce de promotion', async ({ page }) => {
    await page.goto('/analyse');
    await page.getByLabel('Collez un PGN').fill('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    await page.getByRole('button', { name: 'Charger et analyser' }).click();
    await move(page, 'a7', 'a8');
    await page.getByRole('button', { name: 'Cavalier' }).click();
    await expect(page.locator('.mv.active')).toHaveText(/a8=C/);
  });

  test('le moteur en direct propose des coups', async ({ page }) => {
    await page.goto('/analyse?coups=f3 e5 g4');
    await page.getByRole('button', { name: 'Moteur en direct' }).click();
    await expect(page.locator('.line').first()).toContainText('Dh4#', { timeout: 20_000 });
    await expect(page.locator('.line b').first()).toHaveText('−M1');
  });
});

test('puzzle : faux coup, puis solution complète', async ({ page }) => {
  // Un seul puzzle, en deux coups, dont on connaît la réponse.
  await page.route('**/data/puzzles.json', (r) =>
    r.fulfill({
      json: {
        themes: ['short', 'hangingPiece'],
        openings: ['Benoni_Defense'],
        rows: [['000aY', 'r4rk1/pp3ppp/2n1b3/q1pp2B1/8/P1Q2NP1/1PP1PP1P/2KR3R w - - 0 15', 'g5e7 a5c3 b2c3 c6e7', 1440, [0, 1], 0]],
      },
    }),
  );
  await page.goto('/puzzles');
  // L'adversaire joue d'abord ; on attend que ce soit à nous.
  await expect(page.getByRole('button', { name: 'Indice' })).toBeEnabled();
  await move(page, 'a7', 'a6', 'black');
  await expect(page.getByRole('heading', { name: "a6 n'est pas le bon coup" })).toBeVisible();
  await expect(page.locator('.stats small.down')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Aux Noirs de jouer' })).toBeVisible();
  await move(page, 'a5', 'c3', 'black');
  // Les Blancs reprennent tout seuls, puis c'est de nouveau à nous.
  await expect(page.locator('cg-board piece.white.queen')).toHaveCount(0);
  await page.waitForTimeout(700);
  await move(page, 'c6', 'e7', 'black');
  await expect(page.getByRole('heading', { name: 'Résolu : Cxe7' })).toBeVisible();
  await expect(page.locator('.task')).toContainText('Pièce en prise');
  await expect(page.locator('.stats')).toContainText('sur 1');
});
