import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FR } from './fr';
import { hour, labels, lang, setLang, t } from './i18n';

afterEach(() => lang.set('en'));

describe('langue', () => {
  it('traduit et remplit les valeurs', async () => {
    expect(t('{games} of {total}', { games: '3 games', total: 9 })).toBe('3 games of 9');
    await setLang('fr');
    expect(t('{games} of {total}', { games: '3 parties', total: 9 })).toBe('3 parties sur 9');
    expect(t('phrase absente')).toBe('phrase absente');
  });

  it('relit les libellés à chaque accès', async () => {
    const list = labels({ win: 'Win' });
    expect(list.win).toBe('Win');
    await setLang('fr');
    expect(list.win).toBe('Victoire');
    expect(Object.keys(list)).toEqual(['win']);
  });

  it('écrit les heures', async () => {
    expect([0, 9, 12, 15].map(hour)).toEqual(['12\u00a0am', '9\u00a0am', '12\u00a0pm', '3\u00a0pm']);
    await setLang('fr');
    expect(hour(15)).toBe('15\u00a0h');
  });

  it('a une traduction française pour chaque phrase du site, avec les mêmes valeurs', () => {
    const root = join(process.cwd(), 'src/app');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|html)$/.test(f) && !/spec\.ts$|fr\.ts$/.test(f));
    const keys = new Set<string>();
    for (const f of files) {
      const text = readFileSync(join(root, f), 'utf8');
      for (const m of text.matchAll(/(?<![\w.])t\((?:\w+ \? )?'((?:[^'\\]|\\.)+)'(?: : '((?:[^'\\]|\\.)+)')?/g)) for (const k of [m[1], m[2]]) if (k) keys.add(k.replace(/\\'/g, "'"));
      for (const m of text.matchAll(/plural\([^']*'([^']+)'(?:, '([^']+)')?\)/g)) keys.add(m[1]).add(m[2] ?? `${m[1]}s`);
      for (const m of text.matchAll(/option\([^,]+, '([^']+)'\)/g)) keys.add(m[1]);
      for (const m of text.matchAll(/labels\(\{([^}]*)\}\)/g)) for (const v of m[1].matchAll(/: '([^']+)'/g)) keys.add(v[1]);
    }
    for (const k of ['English', 'Français']) keys.delete(k);
    expect(keys.size).toBeGreaterThan(400);
    expect([...keys].filter((k) => !(k in FR))).toEqual([]);
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    expect(Object.entries(FR).filter(([en, fr]) => holes(en) !== holes(fr))).toEqual([]);
  });
});
