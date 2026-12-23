import { Injectable } from '@angular/core';
import { OpeningBook, OpeningClassifier } from '../chess/openings';

@Injectable({ providedIn: 'root' })
export class OpeningsService {
  private instance: Promise<OpeningClassifier> | null = null;

  /** Le livre d'ouvertures (57 Ko compressé) n'est chargé qu'à la première utilisation. */
  classifier(): Promise<OpeningClassifier> {
    this.instance ??= fetch(new URL('data/openings.json', document.baseURI))
      .then((r) => {
        if (!r.ok) throw new Error(`openings.json : ${r.status}`);
        return r.json() as Promise<OpeningBook>;
      })
      .then((book) => new OpeningClassifier(book))
      .catch((e: unknown) => {
        this.instance = null;
        throw e;
      });
    return this.instance;
  }
}
