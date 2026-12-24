import { t } from '../i18n';
import { Game, Profile } from '../models';
import { LichessGame, fromLichess } from './adapters';
import type { ImportOptions } from './chesscom';
import { ImportError, fetchRetry } from './http';

const API = 'https://lichess.org/api';
const BATCH = 60;
const OVERLAP = 7 * 86_400_000;

/** Lichess envoie au plus ~20 parties par seconde sans compte : on borne le premier import. */
export const LICHESS_MAX_GAMES = 1500;

export async function importLichess({ profile, openings, signal, onBatch }: ImportOptions): Promise<Profile> {
  const user = encodeURIComponent(profile.username);
  const player = await fetchRetry(`${API}/user/${user}`, { signal }).then(
    (r) => r.json() as Promise<{ username: string; disabled?: boolean; count?: { all: number } }>,
  );
  if (player.disabled) throw new ImportError('not-found', t('This Lichess account is closed.'));
  if (!player.count?.all) throw new ImportError('empty', t('This player has no games on Lichess yet.'));

  const params = new URLSearchParams({
    max: String(LICHESS_MAX_GAMES),
    moves: 'true',
    clocks: 'true',
    accuracy: 'true',
    opening: 'false',
  });
  // Une semaine de recouvrement rattrape les parties longues terminées depuis.
  if (profile.newest) params.set('since', String(profile.newest - OVERLAP));
  const res = await fetchRetry(`${API}/games/user/${user}?${params}`, { signal, headers: { Accept: 'application/x-ndjson' } });

  // En synchronisation, on ignore combien de parties sont nouvelles : progression indéterminée.
  const expected = profile.newest ? null : Math.min(player.count.all, LICHESS_MAX_GAMES);
  let received = 0;
  let newest = profile.newest ?? 0;
  let batch: Game[] = [];

  for await (const line of readLines(res)) {
    const raw = JSON.parse(line) as LichessGame;
    received++;
    // Une partie en cours sera relue une fois terminée.
    if (raw.status === 'started' || raw.status === 'created') continue;
    newest = Math.max(newest, raw.createdAt);
    const game = fromLichess(raw, profile.username, profile.key, openings);
    if (game) batch.push(game);
    if (batch.length >= BATCH) {
      await onBatch(batch, expected ? Math.min(0.99, received / expected) : null);
      batch = [];
    }
  }
  await onBatch(batch, 1);
  return { ...profile, username: player.username, newest };
}

export async function* readLines(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const l of lines) if (l.trim()) yield l;
      if (done) break;
    }
  } catch (e) {
    if (e instanceof DOMException) throw e;
    throw new ImportError('network', t('The connection dropped during the import. Start it again: games already received are kept.'));
  }
  if (buffer.trim()) yield buffer;
}
