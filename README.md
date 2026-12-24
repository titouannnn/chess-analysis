<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="" />
</p>

<h1 align="center">Chess Analysis</h1>

<p align="center">
  Voyez ce que vos parties disent de votre jeu.<br />
  Importez Chess.com ou Lichess, repérez ce qui coince, travaillez-le.
</p>

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.webp" width="960" alt="Visite du site : import d'un pseudo, tableau de bord, arbre des ouvertures, fiche, Labo et analyse d'une partie" /></a>
</p>

<p align="center"><a href="docs/demo.mp4">Voir la vidéo avec le son</a></p>

Tout se passe dans le navigateur : pas de compte, pas de serveur. Les parties sont enregistrées sur l'appareil et Stockfish y tourne aussi.

## Ce que fait le site

- **Tableau de bord** : votre classement, vos résultats, ce qui est à travailler et ce qui marche. Les onglets donnent le détail : activité, adversaires, horaires, séances, pendule, déroulement.
- **Ouvertures** : votre répertoire sur l'échiquier et en arbre. La hauteur d'une case dit la fréquence du coup, sa couleur dit s'il vous réussit.
- **Fiche d'ouverture** : performance Elo, variantes, sortie du livre, erreurs qui reviennent avec le bon coup, progression, adversaires, pendule, roque, durée, parties.
- **Labo** : 14 mesures à croiser avec 18 critères. L'adresse garde la question, vous pouvez la partager.
- **Analyse** : Stockfish 19, courbe d'avantage, précision, variantes, import PGN et FEN, moteur en direct, rejeu des erreurs.
- **Puzzles** : 2 174 puzzles à votre niveau, par thème ou par ouverture, et vos propres erreurs en exercices.

Les résultats portent la notation des échecs : `!!` et `!` au-dessus de ce que prédit l'écart de classement, `?` et `??` en dessous, `=` conforme, `∞` trop peu de parties pour juger.

| Tableau de bord | Ouvertures | Analyse |
| --- | --- | --- |
| ![Tableau de bord](docs/bilan.webp) | ![Répertoire d'ouvertures](docs/ouvertures.webp) | ![Analyse d'une partie](docs/analyse.webp) |

`Ctrl K` ouvre la recherche partout. Raccourcis de la page d'analyse : `←` `→` pour les coups, `↑` `↓` pour le début et la fin, `F` pour retourner l'échiquier, `M` pour le moteur.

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
  ui/         échiquier, graphiques, composants propres au site
  features/   une page par dossier
src/ui/       composants shadcn (portage Angular spartan/ui, style Vega), copiés et modifiables
src/styles/   thème clair et sombre, échiquier, pièces
public/
  data/       ouvertures, puzzles, parties de démonstration
  engine/     Stockfish 19 lite (WebAssembly)
e2e/          tests Playwright et réponses d'API enregistrées
scripts/      génération des fichiers de public/data
```

## À savoir

- **Classements Chess.com.** L'API donne le classement d'*après* la partie, si bien qu'un adversaire battu paraît toujours plus faible. L'écart d'avant la partie est reconstitué avant de calculer le score attendu.
- **Livre d'ouvertures.** Il ne contient que les positions qui portent un nom : un coup « après la sortie du livre » peut très bien être de la théorie.
- **Précision.** Elle suit la méthode publiée par Lichess. Elle peut différer de celle des sites, qui analysent plus profondément ou avec une autre formule.
- **Lichess** limite le débit sans compte : le premier import prend les 1 500 parties les plus récentes. Lichess ne dit pas non plus pourquoi une partie est nulle (accord, répétition ou 50 coups) : ces nulles sont comptées comme « Accord mutuel ».
- Seules les parties d'échecs classiques sont importées, sans les variantes.

## Interface

Les composants viennent de [spartan/ui](https://www.spartan.ng), le portage de shadcn/ui pour Angular. Comme avec shadcn, leur code est dans le dépôt (`src/ui`). Les couleurs sont les variables habituelles de shadcn, dans `src/styles/theme.css`.

Pour en ajouter un, `components.json` est déjà réglé. L'outil installe Nx : lancez-le dans une copie du projet, puis reprenez le dossier généré.

## Licences

Le code de ce dépôt est sous licence MIT (voir `LICENSE`). Il utilise des composants sous **GPL-3.0** : [Stockfish.js](https://github.com/nmrugg/stockfish.js), [chessground](https://github.com/lichess-org/chessground) et [chessops](https://github.com/niklasf/chessops). Une version compilée du site les contient et se distribue donc aux conditions de la GPL-3.0. Les puzzles et les noms d'ouvertures viennent de Lichess (CC0).
