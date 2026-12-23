// Régénère les données statiques compactes de public/data.
//   node scripts/build-data.mjs --openings openings.json --puzzles puzzles.json --demo games.json
// - openings : export JSON { eco, name, moves (UCI) }[] (jeu de données CC0 lichess-org/chess-openings)
// - puzzles  : extrait de la base de puzzles Lichess (CC0), un objet par puzzle
// - demo     : archives brutes de l'API Chess.com, [{ games: [...] }]
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const write = (name, data) => {
  const text = JSON.stringify(data);
  writeFileSync(join(root, 'public/data', name), text);
  console.log(`${name} : ${(text.length / 1024).toFixed(0)} Ko`);
};

// On réutilise le code de l'application plutôt que d'en dupliquer la logique.
const tmp = mkdtempSync(join(root, 'node_modules/.data-'));
try {
  const out = join(tmp, 'lib.mjs');
  await build({
    stdin: {
      contents: `export * from './src/app/core/chess/openings'; export * from './src/app/core/data/adapters';
        export { Chess } from 'chessops/chess'; export { makeFen } from 'chessops/fen'; export { parseUci } from 'chessops/util';`,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'error',
  });
  const lib = await import(pathToFileURL(out).href);

  if (arg('openings')) {
    const book = {};
    for (const o of read(arg('openings'))) {
      const pos = lib.Chess.default();
      for (const uci of o.moves.split(' ')) pos.play(lib.parseUci(uci));
      // Quelques noms séparent la famille de la variante par une virgule.
      const name = o.name.includes(':') ? o.name : o.name.replace(', ', ': ');
      book[lib.positionKey(lib.makeFen(pos.toSetup()))] ??= [o.eco, name];
    }
    write('openings.json', book);
  }

  if (arg('puzzles')) {
    const themes = [];
    const tags = [];
    const index = (list, v) => (list.includes(v) ? list.indexOf(v) : list.push(v) - 1);
    const rows = read(arg('puzzles')).map((p) => [
      p.PuzzleId,
      p.FEN,
      p.Moves,
      +p.Rating,
      p.Themes.split(' ').filter(Boolean).map((t) => index(themes, t)),
      p.OpeningTags ? index(tags, p.OpeningTags.split(' ')[0]) : -1,
    ]);
    write('puzzles.json', { themes, openings: tags, rows });
  }

  if (arg('demo')) {
    const book = new lib.OpeningClassifier(JSON.parse(readFileSync(join(root, 'public/data/openings.json'), 'utf8')));
    const raw = read(arg('demo')).flatMap((m) => m.games);
    const count = {};
    for (const g of raw) for (const c of ['white', 'black']) count[g[c].username] = (count[g[c].username] ?? 0) + 1;
    const player = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
    const games = raw
      .map((g) => lib.fromChesscom(g, player, 'demo', book))
      .filter(Boolean)
      .sort((a, b) => b.date - a.date)
      .slice(0, 400);
    // Les adversaires n'ont pas à figurer dans une démo.
    games.forEach((g, i) => Object.assign(g, { id: `demo:${i}`, url: '', opponent: `Adversaire ${i + 1}` }));
    write('demo.json', games);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
