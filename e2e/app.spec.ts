import { expect, move, openDemo, test } from './support';

test.describe('import', () => {
  test('Chess.com : importe, affiche, puis rouvre sans réseau', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Username', { exact: true }).fill('titouannnnnn');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/dashboard/);
    await expect(page.getByTestId('total')).toHaveText('23 games of 23');
    await expect(page.locator('ca-line-chart svg').first()).toBeVisible();

    await page.unrouteAll();
    await page.route(/chess\.com|lichess/, (r) => r.abort());
    await page.reload();
    await expect(page.getByTestId('total')).toHaveText('23 games of 23');
  });

  test('Lichess : importe le flux de parties', async ({ page }) => {
    await page.goto('/');
    await page.getByText('Lichess', { exact: true }).click();
    await page.getByLabel('Username', { exact: true }).fill('joueurtest');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'JoueurTest' })).toBeVisible();
    await expect(page.getByTestId('total')).toHaveText('60 games of 60');
  });

  test('reconnaît une adresse de profil collée', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Username', { exact: true }).fill('https://lichess.org/@/JoueurTest');
    await expect(page.getByLabel('Username', { exact: true })).toHaveValue('JoueurTest');
    await expect(page.getByRole('radio', { name: 'Lichess' }).or(page.getByRole('button', { name: 'Lichess' }))).toHaveAttribute('data-state', 'on');
  });

  test('explique un pseudo introuvable ou invalide', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Username', { exact: true }).fill('inconnu');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('No player “inconnu” on Chess.com');
    await page.getByLabel('Username', { exact: true }).fill('a b');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('only has letters');
  });

  test('les anciennes adresses mènent toujours au bon endroit', async ({ page }) => {
    await page.goto('/stats-elo?pseudo=titouannnnnn&platform=chess.com');
    await expect(page.getByTestId('total')).toHaveText('23 games of 23');
    await page.goto('/chessboard');
    await expect(page).toHaveURL(/\/analysis$/);
  });
});

test('les filtres s’appliquent partout', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('group', { name: 'Color played' }).or(page.getByRole('radiogroup', { name: 'Color played' })).getByText('Black').click();
  await expect(page.getByTestId('total')).not.toHaveText('400 games of 400');
  const count = (await page.getByTestId('total').textContent())!.split(' of')[0];
  await page.getByRole('link', { name: 'Games', exact: true }).click();
  await expect(page.getByTestId('matching')).toHaveText(count);
  await page.getByRole('searchbox').fill('sicilian');
  await expect(page.locator('tbody tr').first()).toContainText('Sicilian Defense');
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByText('No matching games')).toBeVisible();
});

test('répertoire : l’échiquier et l’arbre restent d’accord', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Openings', exact: true }).click();
  await move(page, 'e2', 'e4');
  await expect(page.locator('.crumbs')).toContainText('1. e4');
  await page.getByRole('button', { name: /^1… c5 / }).click();
  await expect(page.getByTestId('position')).toHaveText('Sicilian Defense');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.crumbs')).not.toContainText('c5');
  await page.getByText('As Black', { exact: true }).click();
  await expect(page.getByTestId('position')).toHaveText('Your repertoire as Black');
});

test('fiche d’ouverture : tous les onglets, et la variante s’applique partout', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Openings', exact: true }).click();
  // Le tableau de bord cite aussi cette ouverture : on attend d'avoir changé de page.
  await expect(page.getByRole('heading', { level: 1, name: 'Openings' })).toBeVisible();
  await page.getByRole('link', { name: 'Italian Game', exact: true }).click();
  await expect(page.getByTestId('opening-name')).toHaveText('Italian Game');
  for (const [tab, text] of [
    ['Essentials', 'Elo performance'],
    ['Out of book', 'What comes right after'],
    ['Mistakes', 'Stockfish has not seen any'],
    ['Progress', 'By quarter'],
    ['Opponents', 'Rating gap'],
    ['Clock', 'At move 20'],
    ['Course of play', 'Your castling'],
    ['Games', 'Opponent'],
  ]) {
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await expect(page.getByRole('tabpanel').getByText(text).first()).toBeVisible();
  }
  const all = await page.locator('ca-mosaic canvas').getAttribute('aria-label');
  await page.getByRole('tab', { name: 'Variations' }).click();
  await page.getByRole('tabpanel').getByRole('button').first().click();
  await expect(page.locator('ca-mosaic canvas')).not.toHaveAttribute('aria-label', all!);
});

test('Labo : la question change les résultats et se garde dans l’adresse', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'Lab', exact: true }).click();
  await page.getByLabel('Measure', { exact: true }).selectOption('gap');
  await page.getByLabel('By', { exact: true }).selectOption('hour');
  await expect(page).toHaveURL(/measure=gap&by=hour/);
  await expect(page.getByTestId('lab-rows').getByRole('button').first()).toContainText(/[ap]m/);
  await page.getByTestId('lab-rows').getByRole('button').first().click();
  await expect(page.getByTestId('lab-rows').getByRole('link').first()).toBeVisible();
  await page.getByLabel('Then by').selectOption('color');
  await expect(page.getByRole('columnheader', { name: 'White' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('By', { exact: true })).toHaveValue('hour');
});

test('recherche globale : ouvre une fiche au clavier', async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').locator('input').fill('scandinavian');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('opening-name')).toHaveText('Scandinavian Defense');
});

test('le menu joueur change le thème et les pièces, et s’en souvient', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: /Preferences/ }).click();
  await page.getByText('Dark').click();
  await page.getByText('Geometric').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.goto('/analysis');
  await expect(page.locator('ca-board')).toHaveClass(/geo/);
});

test('langue : tout passe en français, notation comprise, et s’en souvient', async ({ page }) => {
  await openDemo(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: /Preferences/ }).click();
  await page.getByText('Français').click();
  await expect(page.getByTestId('total')).toHaveText('400 parties sur 400');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page).toHaveTitle('Tableau de bord · Chess Analysis');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Ouvertures', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ouvertures' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Partie italienne', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Ouvertures' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cf3/ }).first()).toBeVisible();
  // Le choix se fait aussi dès l'accueil.
  await page.goto('/');
  await page.getByText('English', { exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('See what your games say');
});

test.describe('analyse', () => {
  test('analyse une partie, situe les erreurs et permet de les rejouer', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('link', { name: 'Games', exact: true }).click();
    await page.locator('tbody a').nth(2).click();
    await page.getByText('Quick', { exact: true }).click();
    await page.getByRole('button', { name: 'Analyze the game' }).click();
    await expect(page.getByRole('rowheader', { name: 'Accuracy', exact: true })).toBeVisible({ timeout: 40_000 });
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.mv.active')).toHaveText(/^\s*d4/);

    await page.locator('.report .actions button:enabled').first().click();
    await expect(page.getByRole('heading', { name: 'Replay the mistakes' })).toBeVisible();
    await page.getByRole('button', { name: 'Show the solution' }).click();
    await expect(page.getByText('The right move was')).toBeVisible();
    await page.getByRole('button', { name: 'Quit' }).click();

    // Le rapport est conservé.
    await page.reload();
    await expect(page.getByRole('rowheader', { name: 'Accuracy', exact: true })).toBeVisible();
  });

  test('importe un PGN avec variantes et signale les textes illisibles', async ({ page }) => {
    await page.goto('/analysis');
    await page.getByLabel('Paste a PGN').fill('1. e4 e5 2. Ke3');
    await page.getByRole('button', { name: 'Load and analyze' }).click();
    await expect(page.getByRole('alert')).toContainText('Unreadable move: “Ke3”');
    await page.getByLabel('Paste a PGN').fill('[White "Morphy"]\n\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');
    await page.getByRole('button', { name: 'Load and analyze' }).click();
    await expect(page.getByText('Morphy')).toBeVisible();
    await expect(page.locator('.variation')).toContainText('1… c5');
    await page.locator('.variation button').first().click();
    await page.getByRole('button', { name: 'Delete variation' }).click();
    await expect(page.locator('.variation')).toHaveCount(0);
  });

  test('jouer un autre coup crée une variante', async ({ page }) => {
    await page.goto('/analysis?moves=e4 e5');
    await expect(page.locator('.mv.active')).toHaveText(/e5/);
    await page.keyboard.press('ArrowLeft');
    await move(page, 'c7', 'c5');
    await expect(page.locator('.variation')).toContainText('1… c5');
  });

  test('demande la pièce de promotion', async ({ page }) => {
    await page.goto('/analysis');
    await page.getByLabel('Paste a PGN').fill('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    await page.getByRole('button', { name: 'Load and analyze' }).click();
    await move(page, 'a7', 'a8');
    await page.getByRole('button', { name: 'Knight' }).click();
    await expect(page.locator('.mv.active')).toHaveText(/a8=N/);
  });

  test('le moteur en direct propose des coups', async ({ page }) => {
    await page.goto('/analysis?moves=f3 e5 g4');
    await page.getByRole('button', { name: 'Live engine' }).click();
    await expect(page.locator('.line').first()).toContainText('Qh4#', { timeout: 20_000 });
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
  await expect(page.getByRole('button', { name: 'Hint' })).toBeEnabled();
  await move(page, 'a7', 'a6', 'black');
  await expect(page.getByRole('heading', { name: 'a6 is not the right move' })).toBeVisible();
  await expect(page.locator('.stats small.down')).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Black to play' })).toBeVisible();
  await move(page, 'a5', 'c3', 'black');
  // Les Blancs reprennent tout seuls, puis c'est de nouveau à nous.
  await expect(page.locator('cg-board piece.white.queen')).toHaveCount(0);
  await page.waitForTimeout(700);
  await move(page, 'c6', 'e7', 'black');
  await expect(page.getByRole('heading', { name: /Solved: Nxe7/ })).toBeVisible();
  await expect(page.locator('.task')).toContainText('Hanging piece');
  await expect(page.getByTestId('puzzle-stats')).toContainText('out of 1');
});
