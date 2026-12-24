import { option, t } from '../../core/i18n';
import { OUTCOME_LETTERS } from '../../ui/score-mark';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { openingName } from '../../core/chess/openings';
import { ANALYSIS_LEVELS, AnalysisService } from '../../core/engine/analysis.service';
import { LibraryStore } from '../../core/library.store';
import { Game, OUTCOME_LABELS, Outcome, TERMINATION_LABELS, TIME_CLASS_LABELS } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, formatTimeControl, moveCount, plural } from '../../ui/format';
import { Icon } from '../../ui/icon';
import { NoGames } from '../../ui/no-games';

type SortKey = 'date' | 'opponent' | 'moves' | 'accuracy';
const PAGE = 50;
const BATCH = 10;

const strip = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

@Component({
  selector: 'ca-games',
  imports: [FormsModule, RouterLink, HlmButton, HlmCard, HlmInput, HlmNativeSelectImports, HlmTableImports, FilterBar, NoGames, Icon],
  templateUrl: './games.html',
  styleUrl: './games.css',
})
export class Games {
  protected readonly t = t;
  protected readonly library = inject(LibraryStore);
  protected readonly analysis = inject(AnalysisService);
  private readonly settings = inject(SettingsStore);

  protected readonly query = signal('');
  protected readonly outcome = signal<Outcome | 'all'>('all');
  protected readonly sort = signal<{ key: SortKey; asc: boolean }>({ key: 'date', asc: false });

  private readonly rows = computed(() => {
    const analyses = this.analysis.analyses();
    return this.library.filtered().map((game) => ({
      game,
      opening: openingName(game.opening),
      moves: moveCount(game),
      // Notre analyse d'abord, sinon celle de la plateforme.
      accuracy: analyses.get(game.moves)?.accuracy[game.color] ?? game.accuracy ?? null,
      analysed: analyses.has(game.moves),
    }));
  });

  protected readonly matching = computed(() => {
    const words = strip(this.query()).split(/\s+/).filter(Boolean);
    const outcome = this.outcome();
    const { key, asc } = this.sort();
    const list = this.rows().filter((r) => {
      if (outcome !== 'all' && r.game.outcome !== outcome) return false;
      if (!words.length) return true;
      const text = strip(`${r.game.opponent} ${r.opening} ${r.game.opening} ${r.game.eco}`);
      return words.every((w) => text.includes(w));
    });
    if (key !== 'date') {
      const value = (r: (typeof list)[number]): number =>
        key === 'opponent' ? r.game.opponentRating : key === 'moves' ? r.moves : (r.accuracy ?? (asc ? 1000 : -1));
      list.sort((a, b) => value(b) - value(a));
    }
    return asc ? list.reverse() : list;
  });

  /** Repart d'une page dès que la liste change. */
  protected readonly limit = linkedSignal({ source: this.matching, computation: () => PAGE });
  protected readonly visible = computed(() => this.matching().slice(0, this.limit()));

  protected readonly toAnalyse = computed(() => this.matching().filter((r) => !r.analysed).slice(0, BATCH).map((r) => r.game));
  protected readonly outcomes: { value: Outcome | 'all'; label: string }[] = [
    option('all' as const, 'All results'),
    option('win' as const, 'Wins'),
    option('loss' as const, 'Losses'),
    option('draw' as const, 'Draws'),
  ];

  protected readonly letters = OUTCOME_LETTERS;
  protected readonly plural = plural;
  protected readonly number = formatNumber;
  protected readonly percent = formatPercent;
  protected readonly date = formatDate;
  protected readonly timeControl = (g: Game): string => `${TIME_CLASS_LABELS[g.timeClass]} ${formatTimeControl(g.timeControl)}`;
  protected readonly result = (g: Game): string => `${OUTCOME_LABELS[g.outcome]}, ${TERMINATION_LABELS[g.termination].toLowerCase()}`;
  protected readonly levelDepth = computed(() => ANALYSIS_LEVELS[this.settings.level()].depth);

  protected sortBy(key: SortKey): void {
    this.sort.update((s) => ({ key, asc: s.key === key ? !s.asc : false }));
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    const s = this.sort();
    return s.key === key ? (s.asc ? 'ascending' : 'descending') : null;
  }

  protected more(): void {
    this.limit.update((n) => n + PAGE);
  }

  protected analyseBatch(): void {
    void this.analysis.analyseMany(this.toAnalyse(), this.settings.level());
  }
}
