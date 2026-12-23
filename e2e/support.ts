import { Page, test as base, expect } from '@playwright/test';
import { join } from 'node:path';

const FIXTURES = join(__dirname, 'fixtures');
const CORS = { 'access-control-allow-origin': '*' };

/** Remplace Chess.com et Lichess par des réponses réelles enregistrées (adversaires anonymisés). */
export async function mockApis(page: Page): Promise<void> {
  await page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url();
    if (url.includes('/inconnu')) return route.fulfill({ status: 404, headers: CORS, json: { code: 0 } });
    const base = 'https://api.chess.com/pub/player/titouannnnnn/games';
    if (url.endsWith('/games/archives')) return route.fulfill({ headers: CORS, json: { archives: [`${base}/2026/11`, `${base}/2026/12`] } });
    const month = /games\/(\d+)\/(\d+)$/.exec(url);
    if (month) return route.fulfill({ headers: CORS, path: join(FIXTURES, `chesscom-${month[1]}-${month[2]}.json`), contentType: 'application/json' });
    return route.fulfill({ headers: CORS, json: { url: 'https://www.chess.com/member/Titouannnnnn' } });
  });
  await page.route('https://lichess.org/api/**', (route) =>
    route.request().url().includes('/games/user/')
      ? route.fulfill({ headers: CORS, path: join(FIXTURES, 'lichess.ndjson'), contentType: 'application/x-ndjson' })
      : route.fulfill({ headers: CORS, json: { username: 'JoueurTest', count: { all: 60 } } }),
  );
}

export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await mockApis(page);
      await use(errors);
      expect(errors, 'erreurs JavaScript dans la page').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function openDemo(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'joueur de démonstration' }).click();
  await expect(page.getByTestId('total')).toHaveText('400 parties sur 400');
}

/** Clique une case, l'échiquier étant vu du côté indiqué. */
export async function clickSquare(page: Page, square: string, side: 'white' | 'black' = 'white'): Promise<void> {
  const box = (await page.locator('ca-board cg-board').boundingBox())!;
  const file = square.charCodeAt(0) - 97;
  const rank = +square[1] - 1;
  const [x, y] = side === 'white' ? [file, 7 - rank] : [7 - file, rank];
  await page.mouse.click(box.x + ((x + 0.5) * box.width) / 8, box.y + ((y + 0.5) * box.height) / 8);
}

export async function move(page: Page, from: string, to: string, side: 'white' | 'black' = 'white'): Promise<void> {
  await clickSquare(page, from, side);
  await clickSquare(page, to, side);
}
