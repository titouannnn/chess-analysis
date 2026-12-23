import { Component } from '@angular/core';

/** Le roi du jeu géométrique : il se tient sur la case de la page ouverte. */
@Component({
  selector: 'ca-king',
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 100 100" class="block size-full"><path d="M6 6h88v88H6z" fill="var(--flag)" /><path d="M50 18 82 50 50 82 18 50z" fill="#fff" /></svg>`,
})
export class King {}
