import { expect, move, openDemo, test } from './support';

test.describe('import', () => {
  test('Chess.com : importe, affiche, puis rouvre sans réseau', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Pseudo').fill('titouannnnnn');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/tableau-de-bord/);
    await expect(page.getByTestId('total')).toHaveText('23 parties sur 23');
    await expect(page.locator('ca-line-chart svg').first()).toBeVisible();

    await page.unrouteAll();
    await page.route(/chess\.com|lichess/, (r) => r.abort());
    await page.reload();
    await expect(page.getByTestId('total')).toHaveText('23 parties sur 23');
  });

  test('Lichess : importe le flux de parties', async ({ page }) => {
    await page.goto('/');
    await page.getByText('Lichess', { exact: true }).click();
    await page.getByLabel('Pseudo').fill('joueurtest');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'JoueurTest' })).toBeVisible();
    await expect(page.getByTestId('total')).toHaveText('60 parties sur 60');
  });

  test('reconnaît une adresse de profil collée', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Pseudo').fill('https://lichess.org/@/JoueurTest');
    await expect(page.getByLabel('Pseudo')).toHaveValue('JoueurTest');
    await expect(page.getByRole('radio', { name: 'Lichess' }).or(page.getByRole('button', { name: 'Lichess' }))).toHaveAttribute('data-state', 'on');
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
    await expect(page.getByTestId('total')).toHaveText('23 parties sur 23');
    await page.goto('/chessboard');
    await expect(page).toHaveURL(/\/analyse$/);
  });
});

test('les filtres s’appliquent partout', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('group', { name: 'Couleur jouée' }).or(page.getByRole('radiogroup', { name: 'Couleur jouée' })).getByText('Noirs').click();
  await expect(page.getByTestId('total')).not.toHaveText('400 parties sur 400');
  const count = (await page.getByTestId('total').textContent())!.split(' sur')[0];
  await page.getByRole('link', { name: 'Parties', exact: true }).click();
  await expect(page.getByTestId('matching')).toHaveText(count);
  await page.getByRole('searchbox').fill('sicilienne');
  await expect(page.locator('tbody tr').first()).toContainText('Défense sicilienne');
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('Aucune partie ne correspond')).toBeVisible();
});

test('répertoire : l’échiquier et l’arbre restent d’accord', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Ouvertures', exact: true }).click();
  await move(page, 'e2', 'e4');
  await expect(page.locator('.crumbs')).toContainText('1. e4');
  await page.getByRole('button', { name: /^1… c5 / }).click();
  await expect(page.getByTestId('position')).toHaveText('Défense sicilienne');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.crumbs')).not.toContainText('c5');
  await page.getByText('Avec les Noirs', { exact: true }).click();
  await expect(page.getByTestId('position')).toHaveText('Votre répertoire avec les Noirs');
});

test('fiche d’ouverture : tous les onglets, et la variante s’applique partout', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Ouvertures', exact: true }).click();
  await page.getByRole('link', { name: 'Partie italienne' }).click();
  await expect(page.getByTestId('opening-name')).toHaveText('Partie italienne');
  for (const [tab, text] of [
    ["L'essentiel", 'Performance Elo'],
    ['Sortie du livre', 'Ce qui se joue juste après'],
    ['Erreurs', "Stockfish n'a encore vu aucune"],
    ['Progression', 'Par trimestre'],
    ['Adversaires', 'Écart de classement'],
    ['Pendule', 'Au 20e coup'],
    ['Déroulement', 'Votre roque'],
    ['Parties', 'Adversaire'],
  ]) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(page.getByRole('tabpanel').getByText(text).first()).toBeVisible();
  }
  const all = await page.locator('ca-mosaic canvas').getAttribute('aria-label');
  await page.getByRole('tab', { name: 'Variantes' }).click();
  await page.getByRole('tabpanel').getByRole('button').first().click();
  await expect(page.locator('ca-mosaic canvas')).not.toHaveAttribute('aria-label', all!);
});

test('Labo : la question change les résultats et se garde dans l’adresse', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Labo', exact: true }).click();
  await page.getByLabel('Mesure', { exact: true }).selectOption('ecart');
  await page.getByLabel('Par', { exact: true }).selectOption('heure');
  await expect(page).toHaveURL(/mesure=ecart&par=heure/);
  await expect(page.getByTestId('labo-rows').getByRole('button').first()).toContainText(' h');
  await page.getByTestId('labo-rows').getByRole('button').first().click();
  await expect(page.getByTestId('labo-rows').getByRole('link').first()).toBeVisible();
  await page.getByLabel('Puis par').selectOption('couleur');
  await expect(page.getByRole('columnheader', { name: 'Blancs' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Par', { exact: true })).toHaveValue('heure');
});

test('recherche globale : ouvre une fiche au clavier', async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').locator('input').fill('scandinave');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('opening-name')).toHaveText('Défense scandinave');
});

test('le menu joueur change le thème et les pièces, et s’en souvient', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: /Préférences/ }).click();
  await page.getByText('Sombre').click();
  await page.getByText('Géométriques').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.goto('/analyse');
  await expect(page.locator('ca-board')).toHaveClass(/geo/);
});

test.describe('analyse', () => {
  test('analyse une partie, situe les erreurs et permet de les rejouer', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('link', { name: 'Parties', exact: true }).click();
    await page.locator('tbody a').nth(2).click();
    await page.getByText('Rapide', { exact: true }).click();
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
  await expect(page.getByRole('heading', { name: /Résolu.: Cxe7/ })).toBeVisible();
  await expect(page.locator('.task')).toContainText('Pièce en prise');
  await expect(page.getByTestId('puzzle-stats')).toContainText('sur 1');
});
