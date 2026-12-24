import { t } from '../i18n';
import { OpeningClassifier } from '../chess/openings';
import { Game, Profile } from '../models';
import { ChesscomGame, fromChesscom } from './adapters';
import { ImportError, fetchRetry, mapPool } from './http';

const API = 'https://api.chess.com/pub/player';

export interface ImportOptions {
  profile: Profile;
  openings: OpeningClassifier;
  signal: AbortSignal;
  /** Appelé à chaque lot : les parties sont utilisables sans attendre la fin de l'import. */
  onBatch: (games: Game[], progress: number | null) => Promise<void> | void;
}

/** « https://…/games/2024/06 » → « 2024/06 » */
const monthOf = (url: string): string => url.split('/').slice(-2).join('/');

export async function importChesscom({ profile, openings, signal, onBatch }: ImportOptions): Promise<Profile> {
  const user = encodeURIComponent(profile.username.toLowerCase());
  const player = await fetchRetry(`${API}/${user}`, { signal }).then((r) => r.json() as Promise<{ avatar?: string; url?: string }>);
  const { archives } = await fetchRetry(`${API}/${user}/games/archives`, { signal }).then(
    (r) => r.json() as Promise<{ archives: string[] }>,
  );
  if (archives.length === 0) throw new ImportError('empty', t('This player has no games on Chess.com yet.'));

  // Deux jours de marge : les archives ne basculent pas à minuit UTC pile.
  const now = new Date(Date.now() - 2 * 86_400_000);
  const currentMonth = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const done = new Set(profile.doneArchives);
  // Du plus récent au plus ancien : le tableau de bord se remplit d'abord avec ce qui compte.
  const todo = archives.filter((a) => !done.has(monthOf(a))).reverse();

  let finished = 0;
  await mapPool(todo, 3, async (url) => {
    const { games } = await fetchRetry(url, { signal }).then((r) => r.json() as Promise<{ games: ChesscomGame[] }>);
    const batch = games.map((g) => fromChesscom(g, profile.username, profile.key, openings)).filter((g): g is Game => g !== null);
    finished++;
    await onBatch(batch, finished / todo.length);
    // Un mois en cours sera relu à la prochaine synchronisation.
    if (monthOf(url) < currentMonth) done.add(monthOf(url));
  });

  return {
    ...profile,
    // La fiche renvoie le pseudo avec sa casse d'origine dans l'URL.
    username: player.url?.split('/').pop() || profile.username,
    avatar: player.avatar,
    doneArchives: [...done],
  };
}
