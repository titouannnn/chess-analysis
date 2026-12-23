import { DestroyRef, ElementRef, Signal, inject, signal } from '@angular/core';

/** Largeur de l'élément hôte, suivie en continu. À appeler dans un constructeur. */
export function hostWidth(): Signal<number> {
  const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const width = signal(0);
  const observer = new ResizeObserver(([entry]) => width.set(Math.round(entry.contentRect.width)));
  observer.observe(el);
  inject(DestroyRef).onDestroy(() => observer.disconnect());
  return width.asReadonly();
}

/** Graduations rondes couvrant [min, max]. */
export function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw);
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(v);
  return out;
}
