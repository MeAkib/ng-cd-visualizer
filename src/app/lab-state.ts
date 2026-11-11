import { Injectable, computed, inject, signal } from '@angular/core';
import { CdTracker, TickResult } from './cd-tracker';
import { ActionId, StrategyLabel, ViewId } from './catalog';
import { STEP_MS, walkSteps } from './flow-layout';
import { LESSONS } from './lessons';
import { TREE_ORDER } from './tree-data';

export type Panel = 'explore' | 'lessons';
export type Phase = 'predict' | 'running' | 'revealed';

export interface LessonOutcome {
  correct: number;
  total: number;
  actual: string[];
  missed: string[];
  extra: string[];
  explanation: string;
}

/**
 * UI state for the whole lab, as signals.
 *
 * Only components OUTSIDE the measured tree read these (toolbar, side panel). The stage
 * reads just `strategy` and `generation`, and changing those rebuilds the tree on purpose.
 */
@Injectable({ providedIn: 'root' })
export class LabState {
  private readonly tracker = inject(CdTracker);

  readonly view = signal<ViewId>('tree');
  readonly strategy = signal<StrategyLabel>('Eager');
  readonly action = signal<ActionId>('event');
  /** Bump to rebuild the tree with fresh values. */
  readonly generation = signal(0);

  readonly panel = signal<Panel>('explore');
  readonly lessonIndex = signal(0);
  readonly lesson = computed(() => LESSONS[this.lessonIndex()]);
  readonly phase = signal<Phase>('predict');
  readonly predictions = signal<string[]>([]);
  readonly outcome = signal<LessonOutcome | null>(null);
  readonly completed = signal<number[]>([]);
  readonly lessons = LESSONS;

  private revealTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.tracker.setClickHandler((name) => this.onCardClick(name));
    this.tracker.onResult((r) => r && this.onResult(r));
  }

  /** A page (Tree or Flow) is being created. */
  pageInit(view: ViewId): void {
    this.view.set(view);
    if (this.panel() === 'lessons') this.startLesson(this.lessonIndex());
    else this.tracker.setup(this.strategy());
  }

  // ---------- explore ----------

  setStrategy(s: StrategyLabel): void {
    if (s === this.strategy()) return;
    this.tracker.setup(s);
    this.strategy.set(s);
  }

  resetValues(): void {
    this.tracker.setup(this.strategy());
    this.generation.update((g) => g + 1);
  }

  setPanel(p: Panel): void {
    if (p === this.panel()) return;
    this.panel.set(p);
    if (p === 'lessons') {
      this.startLesson(this.lessonIndex());
    } else {
      clearTimeout(this.revealTimer);
      this.tracker.quiet = false;
      this.tracker.pinTarget(null);
      this.tracker.clearGuesses();
      this.resetValues();
    }
  }

  private onCardClick(name: string): void {
    if (this.panel() === 'explore') this.tracker.runOn(name, this.action());
    else this.togglePrediction(name);
  }

  togglePrediction(name: string): void {
    if (this.phase() !== 'predict' || name === 'App') return;
    this.predictions.update((p) => (p.includes(name) ? p.filter((n) => n !== name) : [...p, name]));
    this.tracker.markPredictions(new Set(this.predictions()));
  }

  // ---------- lessons ----------

  startLesson(index: number): void {
    clearTimeout(this.revealTimer);
    const lesson = LESSONS[index];
    this.lessonIndex.set(index);
    this.phase.set('predict');
    this.predictions.set([]);
    this.outcome.set(null);
    this.action.set(lesson.action);
    // Fresh tree for every lesson, shown neutral until the user runs it.
    this.tracker.quiet = true;
    this.tracker.pinTarget(lesson.target);
    this.tracker.setup(lesson.strategy);
    this.strategy.set(lesson.strategy);
    this.generation.update((g) => g + 1);
  }

  runLesson(): void {
    if (this.phase() !== 'predict') return;
    const lesson = this.lesson();
    this.phase.set('running');
    this.tracker.quiet = false;
    this.tracker.runOn(lesson.target, lesson.action);
  }

  private onResult(r: TickResult): void {
    if (this.panel() !== 'lessons' || this.phase() !== 'running' || r.target !== this.lesson().target) return;
    const predicted = new Set(this.predictions());
    const actual = TREE_ORDER.filter((n) => r.checked.has(n));
    const missed = actual.filter((n) => !predicted.has(n));
    const extra = TREE_ORDER.filter((n) => predicted.has(n) && !r.checked.has(n));
    // In the Flow view, wait until the replay has finished before showing the answer.
    const delay = this.view() === 'flow' && r.ticked ? walkSteps(r.checked) * STEP_MS : 300;
    this.revealTimer = setTimeout(() => {
      this.tracker.markGuesses(predicted, r.checked);
      this.outcome.set({
        correct: TREE_ORDER.length - missed.length - extra.length,
        total: TREE_ORDER.length,
        actual,
        missed,
        extra,
        explanation: r.explanation,
      });
      this.phase.set('revealed');
      this.completed.update((c) => (c.includes(this.lessonIndex()) ? c : [...c, this.lessonIndex()]));
    }, delay);
  }
}
