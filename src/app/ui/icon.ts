import { Component, computed, input } from '@angular/core';
import { NgIcon } from '@ng-icons/core';
import {
  lucideArrowUpDown,
  lucideChartLine,
  lucideCheck,
  lucideChevronFirst,
  lucideChevronLast,
  lucideChevronLeft,
  lucideChevronRight,
  lucideCopy,
  lucideCpu,
  lucideExternalLink,
  lucideFlaskConical,
  lucideGitFork,
  lucideLightbulb,
  lucideList,
  lucidePuzzle,
  lucideRefreshCw,
  lucideSearch,
  lucideTarget,
  lucideTrash2,
  lucideUpload,
  lucideX,
} from '@ng-icons/lucide';

/** Les icônes du site : jeu Lucide, comme le reste des composants shadcn. */
const ICONS = {
  chart: lucideChartLine,
  list: lucideList,
  tree: lucideGitFork,
  search: lucideSearch,
  puzzle: lucidePuzzle,
  lab: lucideFlaskConical,
  refresh: lucideRefreshCw,
  left: lucideChevronLeft,
  right: lucideChevronRight,
  first: lucideChevronFirst,
  last: lucideChevronLast,
  flip: lucideArrowUpDown,
  x: lucideX,
  check: lucideCheck,
  external: lucideExternalLink,
  copy: lucideCopy,
  target: lucideTarget,
  bulb: lucideLightbulb,
  cpu: lucideCpu,
  upload: lucideUpload,
  trash: lucideTrash2,
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'ca-icon',
  imports: [NgIcon],
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `<ng-icon [svg]="svg()" [size]="size() + 'px'" />`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(18);
  protected readonly svg = computed(() => ICONS[this.name()]);
}
