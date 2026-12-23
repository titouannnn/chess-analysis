# Chess Analysis

Importez vos parties Chess.com ou Lichess, voyez ce qui marche dans votre jeu, retrouvez vos erreurs et corrigez-les.

![Tableau de bord](docs/tableau-de-bord.webp)

Tout se passe dans le navigateur : pas de compte, pas de serveur. Les parties sont enregistrées sur l'appareil et Stockfish y tourne aussi.

## Ce que fait le site

- **Tableau de bord** : classement, résultats, activité, fins de partie, résultats selon le niveau de l'adversaire. Les rubriques « À travailler » et « Points forts » comparent vos résultats au score attendu d'après l'Elo.
- **Parties** : recherche, filtres, tri, et analyse des parties par lots de dix.
- **Ouvertures** : explorateur de vos propres parties, coup par coup, et bilan par ouverture et variante.
- **Analyse** : Stockfish 19, courbe d'avantage, précision, gaffes, variantes, import PGN et FEN, moteur en direct. « Rejouer les erreurs » vous fait chercher le bon coup.
- **Puzzles** : 2 174 puzzles jouables dans la page, choisis selon votre niveau, un thème ou une ouverture. Vos propres erreurs deviennent aussi des exercices.

![Analyse d'une partie](docs/analyse.webp)

Raccourcis de la page d'analyse : `←` `→` pour les coups, `↑` `↓` pour le début et la fin, `F` pour retourner l'échiquier, `M` pour le moteur.

## Lancer le projet

Il faut Node.js 22.22.3 ou plus récent.

```bash
npm install
```

```bash
npm start
```

Le site est alors sur `http://localhost:4200`. « Essayer avec un joueur de démonstration » fonctionne sans réseau.

| Commande | Rôle |
| --- | --- |
| `npm run build` | Version de production dans `dist/chess-analysis/browser` |
| `npm test` | Tests unitaires |
| `npm run e2e` | Tests de bout en bout (`npx playwright install chromium` la première fois) |

### Mise en ligne

N'importe quel hébergement de fichiers statiques convient, sans en-tête particulier. Il doit seulement renvoyer `index.html` pour les adresses inconnues, car le routage se fait dans le navigateur.

## Organisation du code

```
src/app/
  core/       logique sans interface, testée à part
    chess/    PGN, positions, arbre de coups, ouvertures
    data/     API Chess.com et Lichess, IndexedDB
    engine/   Stockfish, évaluation et classement des coups
    puzzles/  choix des puzzles et progression
    stats/    statistiques et constats
  ui/         échiquier, graphiques, composants communs
  features/   une page par dossier
public/
  data/       ouvertures, puzzles, parties de démonstration
  engine/     Stockfish 19 lite (WebAssembly)
e2e/          tests Playwright et réponses d'API enregistrées
scripts/      génération des fichiers de public/data
```

## À savoir

- **Classements Chess.com.** L'API donne le classement d'*après* la partie, si bien qu'un adversaire battu paraît toujours plus faible. L'écart d'avant la partie est reconstitué avant de calculer le score attendu.
- **Précision.** Elle suit la méthode publiée par Lichess. Elle peut différer de celle des sites, qui analysent plus profondément ou avec une autre formule.
- **Lichess** limite le débit sans compte : le premier import prend les 1 500 parties les plus récentes. Lichess ne dit pas non plus pourquoi une partie est nulle (accord, répétition ou 50 coups) : ces nulles sont comptées comme « Accord mutuel ».
- Seules les parties d'échecs classiques sont importées, sans les variantes.

## Licences

Le code de ce dépôt est sous licence MIT (voir `LICENSE`). Il utilise des composants sous **GPL-3.0** : [Stockfish.js](https://github.com/nmrugg/stockfish.js), [chessground](https://github.com/lichess-org/chessground) et [chessops](https://github.com/niklasf/chessops). Une version compilée du site les contient et se distribue donc aux conditions de la GPL-3.0. Les puzzles et les noms d'ouvertures viennent de Lichess (CC0).
