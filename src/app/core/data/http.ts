export type ImportErrorCode = 'not-found' | 'rate-limit' | 'network' | 'server' | 'empty';

export class ImportError extends Error {
  constructor(readonly code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

const wait = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(id);
      reject(new DOMException('Annulé', 'AbortError'));
    };
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });

/** fetch avec reprise sur coupure réseau, erreur serveur ou limite de débit. */
export async function fetchRetry(url: string, init: RequestInit = {}, retries = 3, baseDelay = 800): Promise<Response> {
  const signal = init.signal ?? undefined;
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= retries;
    let res: Response;
    try {
      res = await fetch(url, init);
    } catch (e) {
      if (isAbort(e)) throw e;
      if (last) throw new ImportError('network', 'Connexion impossible. Vérifiez votre réseau puis réessayez.');
      await wait(baseDelay * 2 ** attempt, signal);
      continue;
    }
    if (res.ok) return res;
    if (res.status === 404 || res.status === 410) throw new ImportError('not-found', 'Joueur introuvable.');
    if (res.status === 429) {
      if (last) throw new ImportError('rate-limit', 'La plateforme limite les demandes. Réessayez dans une minute.');
      await wait(baseDelay * 4 * 2 ** attempt, signal);
      continue;
    }
    if (last || res.status < 500) {
      throw new ImportError('server', `La plateforme a répondu par une erreur (${res.status}). Réessayez plus tard.`);
    }
    await wait(baseDelay * 2 ** attempt, signal);
  }
}

/** Exécute les tâches avec un parallélisme borné, en conservant l'ordre de démarrage. */
export async function mapPool<T>(items: readonly T[], limit: number, run: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await run(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
