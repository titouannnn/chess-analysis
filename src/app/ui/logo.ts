import { Component, input } from '@angular/core';

/** Le cavalier du site : un carré, un arrondi, une encoche. Il prend la couleur du texte. */
@Component({
  selector: 'ca-logo',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="13 12 76 76" [attr.width]="size()" [attr.height]="size()">
      <path fill="currentColor" d="M18 12H48A36 36 0 0 1 84 48V88H40V68L56 50H30A12 12 0 0 1 18 38Z" />
    </svg>
  `,
})
export class Logo {
  readonly size = input(32);
}
