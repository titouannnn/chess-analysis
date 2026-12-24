import { lang } from '../i18n';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { parseSan } from 'chessops/san';

/** Position (plateau, trait, roques) → [code ECO, nom anglais]. */
export type OpeningBook = Record<string, [string, string]>;

export interface OpeningMatch {
  eco: string;
  name: string;
  plies: number;
}

export const UNKNOWN_OPENING: OpeningMatch = { eco: '', name: 'Unknown', plies: 0 };

/** La case en passant varie selon les sources : on ne garde que les trois premiers champs du FEN. */
export const positionKey = (fen: string): string => fen.split(' ', 3).join(' ');

const MAX_BOOK_PLIES = 28;

interface TrieNode {
  pos: Chess | null;
  match: { eco: string; name: string } | null;
  children: Map<string, TrieNode>;
}

/**
 * Reconnaît l'ouverture par position, donc transpositions comprises.
 * Les débuts de partie déjà vus sont mémorisés : importer des milliers de parties reste rapide.
 */
export class OpeningClassifier {
  private readonly root: TrieNode;

  constructor(private readonly book: OpeningBook) {
    this.root = { pos: Chess.default(), match: null, children: new Map() };
  }

  classify(moves: readonly string[]): OpeningMatch {
    let node = this.root;
    let best = UNKNOWN_OPENING;
    const max = Math.min(moves.length, MAX_BOOK_PLIES);
    for (let i = 0; i < max; i++) {
      const next = this.step(node, moves[i]);
      if (!next) break;
      if (next.match) best = { ...next.match, plies: i + 1 };
      node = next;
      // Six demi-coups sans position connue : on est sorti de la théorie.
      if (i + 1 - best.plies >= 6) break;
    }
    return best;
  }

  lookup(fen: string): { eco: string; name: string } | null {
    const hit = this.book[positionKey(fen)];
    return hit ? { eco: hit[0], name: hit[1] } : null;
  }

  private step(node: TrieNode, san: string): TrieNode | null {
    const known = node.children.get(san);
    if (known) return known;
    if (!node.pos) return null;
    const move = parseSan(node.pos, san);
    if (!move) return null;
    const pos = node.pos.clone();
    pos.play(move);
    const child: TrieNode = { pos, match: this.lookup(makeFen(pos.toSetup())), children: new Map() };
    node.children.set(san, child);
    return child;
  }
}

export const openingFamily = (name: string): string => name.split(':')[0].trim();

const FAMILY_FR: Record<string, string> = {
  'Sicilian Defense': 'Défense sicilienne',
  'French Defense': 'Défense française',
  'Caro-Kann Defense': 'Défense Caro-Kann',
  'Italian Game': 'Partie italienne',
  'Ruy Lopez': 'Partie espagnole',
  'Scotch Game': 'Partie écossaise',
  "Queen's Gambit": 'Gambit dame',
  "Queen's Gambit Declined": 'Gambit dame refusé',
  "Queen's Gambit Accepted": 'Gambit dame accepté',
  "Queen's Pawn Game": 'Partie du pion dame',
  "King's Pawn Game": 'Partie du pion roi',
  "King's Pawn": 'Pion roi',
  "Queen's Pawn": 'Pion dame',
  "King's Gambit": 'Gambit roi',
  "King's Gambit Accepted": 'Gambit roi accepté',
  "King's Gambit Declined": 'Gambit roi refusé',
  'English Opening': 'Ouverture anglaise',
  'Scandinavian Defense': 'Défense scandinave',
  'Pirc Defense': 'Défense Pirc',
  'Modern Defense': 'Défense moderne',
  'Philidor Defense': 'Défense Philidor',
  "Petrov's Defense": 'Défense russe (Petrov)',
  'Russian Game': 'Défense russe (Petrov)',
  'Vienna Game': 'Partie viennoise',
  "Bishop's Opening": 'Ouverture du fou',
  'Center Game': 'Partie du centre',
  'Four Knights Game': 'Partie des quatre cavaliers',
  'Three Knights Opening': 'Ouverture des trois cavaliers',
  "King's Knight Opening": 'Ouverture du cavalier roi',
  'Ponziani Opening': 'Ouverture Ponziani',
  'Alekhine Defense': 'Défense Alekhine',
  'Nimzowitsch Defense': 'Défense Nimzowitsch',
  'Slav Defense': 'Défense slave',
  'Semi-Slav Defense': 'Défense semi-slave',
  'Dutch Defense': 'Défense hollandaise',
  "King's Indian Defense": 'Défense est-indienne',
  "King's Indian Attack": 'Attaque est-indienne',
  "Queen's Indian Defense": 'Défense ouest-indienne',
  'Nimzo-Indian Defense': 'Défense nimzo-indienne',
  'Bogo-Indian Defense': 'Défense bogo-indienne',
  'Grünfeld Defense': 'Défense Grünfeld',
  'Indian Defense': 'Défense indienne',
  'Old Indian Defense': 'Vieille défense indienne',
  'Benoni Defense': 'Défense Benoni',
  'Benko Gambit': 'Gambit Benko',
  'Catalan Opening': 'Ouverture catalane',
  'London System': 'Système de Londres',
  'Trompowsky Attack': 'Attaque Trompowsky',
  'Réti Opening': 'Ouverture Réti',
  'Zukertort Opening': 'Ouverture Zukertort',
  'Bird Opening': 'Ouverture Bird',
  "Van't Kruijs Opening": "Ouverture Van't Kruijs",
  'Mieses Opening': 'Ouverture Mieses',
  'Hungarian Opening': 'Ouverture hongroise',
  'Nimzo-Larsen Attack': 'Attaque Nimzo-Larsen',
  'Polish Opening': 'Ouverture polonaise',
  'Grob Opening': 'Ouverture Grob',
  'Elephant Gambit': "Gambit de l'éléphant",
  'Latvian Gambit': 'Gambit letton',
  'Owen Defense': 'Défense Owen',
  'Englund Gambit': 'Gambit Englund',
  'Blackmar-Diemer Gambit': 'Gambit Blackmar-Diemer',
  'Rat Defense': 'Défense du rat',
  'Horwitz Defense': 'Défense Horwitz',
  'Tarrasch Defense': 'Défense Tarrasch',
  'Giuoco Piano': 'Giuoco Piano',
  "Queen's Pawn Defense": 'Défense du pion dame',
  Unknown: 'Ouverture non reconnue',
};

const PIECE_FR: [RegExp, string][] = [
  [/^(?:The )?Main Line$/i, 'ligne principale'],
  [/^Exchange Variation$/i, "variante d'échange"],
  [/^Advance Variation$/i, "variante d'avance"],
  [/^Closed(?: Variation)?$/i, 'variante fermée'],
  [/^Open(?: Variation)?$/i, 'variante ouverte'],
  [/^Classical Variation$/i, 'variante classique'],
  [/^Modern Variation$/i, 'variante moderne'],
  [/^Dragon Variation$/i, 'variante du dragon'],
  [/^Two Knights Defense$/i, 'défense des deux cavaliers'],
  [/^Two Knights Variation$/i, 'variante des deux cavaliers'],
  [/^Four Knights Variation$/i, 'variante des quatre cavaliers'],
  [/^Knight Attack$/i, 'attaque du cavalier'],
  [/^Fried Liver Attack$/i, 'attaque Fegatello'],
  [/^Scotch Gambit$/i, 'gambit écossais'],
  [/^Accelerated London System$/i, 'système de Londres accéléré'],
  [/^(.+) Gambit Accepted$/i, 'gambit $1 accepté'],
  [/^(.+) Gambit Declined$/i, 'gambit $1 refusé'],
  [/^(.+) Countergambit$/i, 'contre-gambit $1'],
  [/^(.+) (?:Variation|Line)$/i, 'variante $1'],
  [/^(.+) Defen[sc]e$/i, 'défense $1'],
  [/^(.+) Attack$/i, 'attaque $1'],
  [/^(.+) Gambit$/i, 'gambit $1'],
  [/^(.+) System$/i, 'système $1'],
  [/^(.+) Opening$/i, 'ouverture $1'],
  [/^(.+) Game$/i, 'partie $1'],
];

function translatePart(part: string): string {
  for (const [re, fr] of PIECE_FR) if (re.test(part)) return part.replace(re, fr);
  return part;
}

/** Traduit la famille et, quand la tournure est régulière, le nom de la variante. */
export function openingFr(name: string): string {
  const [family, ...rest] = name.split(':');
  const key = family.trim();
  let head = FAMILY_FR[key] ?? translatePart(key);
  head = head.charAt(0).toUpperCase() + head.slice(1);
  const tail = rest.join(':').trim();
  return tail ? `${head}\u00a0: ${tail.split(', ').map(translatePart).join(', ')}` : head;
}

/** Nom affiché, dans la langue choisie. */
export const openingName = (name: string): string => (lang() === 'fr' ? openingFr(name) : name === 'Unknown' ? 'Unknown opening' : name);
export const familyName = (name: string): string => openingName(openingFamily(name));

/** Variante seule, sans la famille ; vide s'il n'y en a pas. */
export function variationName(name: string): string {
  const rest = lang() === 'fr' ? openingFr(name).split('\u00a0: ')[1] : name.split(':').slice(1).join(':').trim();
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : '';
}

/** Clé commune entre « King's Pawn Game » et le tag de puzzle « Kings_Pawn_Game ». */
export function openingTag(name: string): string {
  const tag = openingFamily(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.]/g, '')
    .replace(/[\s_]+/g, '_')
    .toLowerCase();
  // Même ouverture, deux noms selon les jeux de données.
  return tag === 'petrovs_defense' ? 'russian_game' : tag;
}
