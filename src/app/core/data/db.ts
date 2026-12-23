import { DBSchema, IDBPDatabase, openDB } from 'idb';
import type { Game, Profile } from '../models';
import type { GameAnalysis } from '../engine/analysis';

interface Schema extends DBSchema {
  profiles: { key: string; value: Profile };
  games: { key: [string, string]; value: Game; indexes: { profile: string } };
  /** Clé : suite de coups de la partie ; valable quel que soit le profil. */
  analyses: { key: string; value: GameAnalysis };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>('chess-analysis', 1, {
    upgrade(d) {
      d.createObjectStore('profiles', { keyPath: 'key' });
      d.createObjectStore('games', { keyPath: ['profile', 'id'] }).createIndex('profile', 'profile');
      d.createObjectStore('analyses', { keyPath: 'key' });
    },
    // Un autre onglet attend une mise à jour du schéma : on lui laisse la place.
    blocking(_c, _b, event) {
      (event.target as IDBDatabase).close();
      connection = null;
    },
    terminated() {
      connection = null;
    },
  });
  return connection;
}

export const storage = {
  profiles: async (): Promise<Profile[]> => (await db()).getAll('profiles'),
  saveProfile: async (p: Profile): Promise<void> => void (await (await db()).put('profiles', p)),
  games: async (profile: string): Promise<Game[]> => (await db()).getAllFromIndex('games', 'profile', profile),
  async saveGames(games: readonly Game[]): Promise<void> {
    if (games.length === 0) return;
    const tx = (await db()).transaction('games', 'readwrite');
    for (const g of games) void tx.store.put(g);
    await tx.done;
  },
  async removeProfile(key: string): Promise<void> {
    const tx = (await db()).transaction(['profiles', 'games'], 'readwrite');
    void tx.objectStore('profiles').delete(key);
    void tx.objectStore('games').delete(IDBKeyRange.bound([key, ''], [key, '\uffff']));
    await tx.done;
  },
  analysis: async (key: string): Promise<GameAnalysis | undefined> => (await db()).get('analyses', key),
  analyses: async (): Promise<GameAnalysis[]> => (await db()).getAll('analyses'),
  saveAnalysis: async (a: GameAnalysis): Promise<void> => void (await (await db()).put('analyses', a)),
};
