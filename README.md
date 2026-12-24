<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="" />
</p>

<h1 align="center">Chess Analysis</h1>

<p align="center">
  See what your games say about your chess.<br />
  Import from Chess.com or Lichess, find what costs you points, work on it.
</p>

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.webp" width="960" alt="Tour of the site: entering a username, dashboard, opening tree, opening report, Lab and game analysis" /></a>
</p>

<p align="center"><a href="docs/demo.mp4">Watch the video with sound</a></p>

Everything happens in the browser: no account, no server. Games are stored on your device, and Stockfish runs there too. The site is in English and French.

## What it does

- **Dashboard**: your rating, your results, what to work on and what goes well. Tabs give the detail: activity, opponents, schedule, sessions, clock, course of play.
- **Openings**: your repertoire on the board and as a tree. The height of a block tells how often a move is played, its color tells whether it works for you.
- **Opening report**: Elo performance, variations, where you leave the book, recurring mistakes with the right move, progress, opponents, clock, castling, length, games.
- **Lab**: 14 measures to cross with 18 criteria. The address keeps the question, so you can share it.
- **Analysis**: Stockfish 19, advantage chart, accuracy, variations, PGN and FEN import, live engine, replay of your mistakes.
- **Puzzles**: 2,174 puzzles at your level, by theme or by opening, and your own mistakes turned into exercises.

Results use chess annotation: `!!` and `!` above what the rating gap predicts, `?` and `??` below, `=` as expected, `∞` too few games to tell.

| Dashboard | Openings | Analysis |
| --- | --- | --- |
| ![Dashboard](docs/dashboard.webp) | ![Opening repertoire](docs/openings.webp) | ![Game analysis](docs/analysis.webp) |

`Ctrl K` opens search anywhere. Shortcuts on the analysis page: `←` `→` for moves, `↑` `↓` for start and end, `F` to flip the board, `M` for the engine.

## Run it

You need Node.js 22.22.3 or later.

```bash
npm install
```

```bash
npm start
```

The site is then at `http://localhost:4200`. "Try it with a demo player" works offline.

| Command | What it does |
| --- | --- |
| `npm run build` | Production build in `dist/chess-analysis/browser` |
| `npm test` | Unit tests |
| `npm run e2e` | End-to-end tests (`npx playwright install chromium` the first time) |

### Deploy

Any static file host works, with no special headers. It only has to return `index.html` for unknown addresses, because routing happens in the browser.

## How the code is organized

```
src/app/
  core/       logic without UI, tested on its own
    chess/    PGN, positions, move tree, openings
    data/     Chess.com and Lichess APIs, IndexedDB
    engine/   Stockfish, evaluation, move classification
    puzzles/  puzzle selection and progress
    stats/    statistics and findings
    i18n.ts   language, and fr.ts for the French text
  ui/         board, charts, components specific to the site
  features/   one folder per page
src/ui/       shadcn components (spartan/ui, the Angular port, Vega style), copied in and editable
src/styles/   light and dark theme, board, pieces
public/
  data/       openings, puzzles, demo games
  engine/     Stockfish 19 lite (WebAssembly)
e2e/          Playwright tests and recorded API responses
scripts/      generates the files in public/data
```

### Languages

English text is written directly in the code, as `t('Best streak')`. French comes from `src/app/core/fr.ts`, loaded only when needed. A test fails when a sentence has no French translation.

## Good to know

- **Chess.com ratings.** The API gives the rating *after* the game, so an opponent you beat always looks weaker. The gap before the game is rebuilt before computing the expected score.
- **Opening book.** It only holds positions that have a name: a move "out of book" may well be theory.
- **Accuracy.** It follows the method published by Lichess. It can differ from what the sites show, since they search deeper or use another formula.
- **Lichess** limits speed without an account: the first import takes the 1,500 most recent games. Lichess does not say why a game was drawn either (agreement, repetition or 50 moves), so those draws count as "Agreement".
- Only standard chess games are imported, not variants.

## Interface

Components come from [spartan/ui](https://www.spartan.ng), the Angular port of shadcn/ui. As with shadcn, their code lives in the repository (`src/ui`). Colors are the usual shadcn variables, in `src/styles/theme.css`.

To add one, `components.json` is already set up. The tool installs Nx: run it in a copy of the project, then bring back the generated folder.

## Licenses

The code in this repository is under the MIT license (see `LICENSE`). It uses components under **GPL-3.0**: [Stockfish.js](https://github.com/nmrugg/stockfish.js), [chessground](https://github.com/lichess-org/chessground) and [chessops](https://github.com/niklasf/chessops). A compiled version of the site contains them, and is therefore distributed under the terms of GPL-3.0. Puzzles and opening names come from Lichess (CC0).
