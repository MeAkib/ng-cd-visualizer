import { Injectable, signal } from '@angular/core';
import { ACTIONS, ActionId, StrategyLabel } from './catalog';
import { STATUS_LABEL, TREE_ORDER, ancestorsOf, childrenOf, walkStatuses } from './tree-data';

/** What a tree node (or the App box) exposes to the tracker. */
export interface NodeHandle {
  name: string;
  card(): HTMLElement | null;
  /** The real value of the plain field (may differ from what is on screen). */
  field(): number;
  run(action: ActionId): void;
}

interface Cause {
  kind: ActionId | 'setup' | 'other';
  target?: string;
}

interface Tick {
  id: number;
  cause: Cause;
  checked: Set<string>;
}

/** The measured result of one tick (or of an action that caused no tick). */
export interface TickResult {
  key: number;
  id: number | null;
  title: string;
  target?: string;
  checked: Set<string>;
  checkedCount: number;
  ticked: boolean;
  explanation: string;
}

/**
 * Measures which component templates Angular checks in each tick.
 *
 * Two kinds of output:
 * - Signals (`lastResult`, `history`) for the side panel. Safe, because the side panel is NOT
 *   an ancestor of the measured tree, so refreshing it never checks the tree.
 * - Direct DOM painting of the cards (classes, status text). The cards are INSIDE the measured
 *   tree, so they must never be updated through Angular state: that would start new ticks.
 */
@Injectable({ providedIn: 'root' })
export class CdTracker {
  readonly lastResult = signal<TickResult | null>(null);
  readonly history = signal<TickResult[]>([]);

  /** When true (a lesson waits for a guess), ticks are recorded but not shown. */
  quiet = false;
  /** Tree view paints statuses at once. Flow view animates them itself. */
  paintStatuses = true;

  private strategy: StrategyLabel = 'Eager';
  private pinned: string | null = null;
  private clickHandler: ((name: string) => void) | null = null;
  private readonly listeners = new Set<(r: TickResult | null) => void>();
  private readonly nodes = new Map<string, NodeHandle>();
  private readonly stale = new Set<string>();
  private tickCount = 0;
  private resultCount = 0;
  private current: Tick | null = null;
  private pending: Cause = { kind: 'setup' };
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- wiring ----------

  register(node: NodeHandle): void {
    this.nodes.set(node.name, node);
  }

  unregister(node: NodeHandle): void {
    if (this.nodes.get(node.name) === node) this.nodes.delete(node.name);
  }

  setClickHandler(fn: (name: string) => void): void {
    this.clickHandler = fn;
  }

  /** Listen to results. `null` means "reset the view" (a lesson is waiting for a guess). */
  onResult(fn: (r: TickResult | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** The tree is about to be (re)created. */
  setup(strategy: StrategyLabel): void {
    this.strategy = strategy;
    this.pending = { kind: 'setup' };
    this.stale.clear();
  }

  /** Keep the ⚡ marker on this node (the lesson target). */
  pinTarget(name: string | null): void {
    this.pinned = name;
  }

  // ---------- running actions ----------

  /** A card was clicked (plain DOM listener, so Angular is not involved). */
  cardClicked(name: string): void {
    this.clickHandler?.(name);
  }

  runOn(name: string, action: ActionId): void {
    const node = this.nodes.get(name);
    if (!node) return;
    const cause: Cause = { kind: action, target: name };
    this.pending = cause;
    const before = this.tickCount;
    node.run(action);
    // If Angular was not notified, no tick happens. Detect that and report it.
    setTimeout(() => {
      if (this.tickCount !== before) return;
      this.pending = { kind: 'other' };
      this.finish(null, cause);
    }, 150);
  }

  // ---------- measuring ----------

  /**
   * Called from a template binding, so it runs only when Angular checks that template.
   * Dev mode runs a second "checkNoChanges" pass in the same tick, so every check in one
   * synchronous run (until the next microtask) counts as one tick.
   */
  recordCheck(name: string): void {
    if (!this.current) {
      this.current = { id: ++this.tickCount, cause: this.pending, checked: new Set() };
      this.pending = { kind: 'other' };
      queueMicrotask(() => {
        const tick = this.current!;
        this.current = null;
        this.finish(tick, tick.cause);
      });
    }
    this.current.checked.add(name);
  }

  private finish(tick: Tick | null, cause: Cause): void {
    const staleBefore = new Set(this.stale);
    this.refreshStale();
    const fixed = [...staleBefore].filter((n) => !this.stale.has(n));

    if (this.quiet) {
      this.paintNeutral();
      this.listeners.forEach((fn) => fn(null));
      return;
    }

    const checked = tick?.checked ?? new Set<string>();
    const result: TickResult = {
      key: ++this.resultCount,
      id: tick?.id ?? null,
      title: causeTitle(cause),
      target: cause.target,
      checked,
      checkedCount: TREE_ORDER.filter((n) => checked.has(n)).length,
      ticked: tick !== null,
      explanation: explain(cause, this.strategy, tick !== null, fixed),
    };
    this.paint(result);
    this.lastResult.set(result);
    this.history.update((h) => [result, ...h].slice(0, 30));
    this.listeners.forEach((fn) => fn(result));
  }

  // ---------- painting cards (direct DOM, on purpose) ----------

  private cards(): [string, HTMLElement][] {
    return [...this.nodes].flatMap(([name, n]) => {
      const card = n.card();
      return card ? [[name, card] as [string, HTMLElement]] : [];
    });
  }

  private paint(r: TickResult): void {
    const statuses = walkStatuses(r.checked);
    for (const [name, card] of this.cards()) {
      card.classList.toggle('is-target', name === (r.target ?? this.pinned));
      if (!this.paintStatuses) continue;
      clearStatus(card);
      const status = statuses.get(name)!;
      card.classList.add(r.ticked ? `st-${status}` : 'st-idle');
      setText(card, '.status', r.ticked ? STATUS_LABEL[status] : 'no tick');
      if (r.ticked && status === 'checked' && !this.reducedMotion) {
        card.animate(
          [{ boxShadow: '0 0 0 6px var(--checked-ring)' }, { boxShadow: '0 0 0 0 transparent' }],
          { duration: 700, easing: 'ease-out' },
        );
      }
    }
  }

  private paintNeutral(): void {
    for (const [name, card] of this.cards()) {
      clearStatus(card);
      card.classList.toggle('is-target', name === this.pinned);
      setText(card, '.status', '');
    }
  }

  /** Lesson: show which nodes the user guessed. */
  markPredictions(predicted: Set<string>): void {
    for (const [name, card] of this.cards()) {
      card.classList.toggle('is-predicted', predicted.has(name));
      const tag = card.querySelector<HTMLElement>('.guess');
      if (!tag) continue;
      tag.hidden = !predicted.has(name);
      tag.className = 'guess g-pending';
      tag.textContent = 'your guess';
    }
  }

  /** Lesson: mark right and wrong guesses after the run. */
  markGuesses(predicted: Set<string>, checked: Set<string>): void {
    for (const [name, card] of this.cards()) {
      card.classList.remove('is-predicted');
      const tag = card.querySelector<HTMLElement>('.guess');
      if (!tag) continue;
      const guessed = predicted.has(name);
      const was = checked.has(name);
      tag.hidden = !guessed && !was;
      if (guessed && was) [tag.className, tag.textContent] = ['guess g-right', '✓ right'];
      else if (was) [tag.className, tag.textContent] = ['guess g-wrong', '✗ missed'];
      else if (guessed) [tag.className, tag.textContent] = ['guess g-wrong', '✗ not checked'];
    }
  }

  clearGuesses(): void {
    for (const [, card] of this.cards()) {
      card.classList.remove('is-predicted');
      const tag = card.querySelector<HTMLElement>('.guess');
      if (tag) tag.hidden = true;
    }
  }

  /** Compare the field value on screen with the real value. */
  private refreshStale(): void {
    for (const [name, node] of this.nodes) {
      const card = node.card();
      const shown = card?.querySelector('.field-value')?.textContent?.trim();
      const badge = card?.querySelector<HTMLElement>('.stale');
      if (shown === undefined || !badge) continue;
      const real = String(node.field());
      const isStale = shown !== real;
      badge.hidden = !isStale;
      badge.querySelector('.stale-real')!.textContent = real;
      if (isStale) this.stale.add(name);
      else this.stale.delete(name);
    }
  }
}

const STATUS_CLASSES = ['st-checked', 'st-passed', 'st-skipped', 'st-unreached', 'st-idle', 'is-cursor'];

export function clearStatus(card: HTMLElement): void {
  card.classList.remove(...STATUS_CLASSES);
}

export function setText(root: HTMLElement, selector: string, text: string): void {
  const el = root.querySelector(selector);
  if (el) el.textContent = text;
}

function causeTitle(cause: Cause): string {
  if (cause.kind === 'setup') return 'Tree created';
  if (cause.kind === 'other') return 'Other tick';
  return `${ACTIONS[cause.kind].label} in ${cause.target}`;
}

/** One-paragraph explanation, based on the rules. The measured result is shown next to it. */
function explain(cause: Cause, strategy: StrategyLabel, ticked: boolean, fixed: string[]): string {
  const t = cause.target ?? '';
  const parents = ancestorsOf(t).join(', ');
  const kids = childrenOf(t);
  const eagerLike = strategy !== 'OnPush';
  const alias = strategy === 'Default' ? ' (Default is just another name for Eager.)' : '';
  let text: string;

  switch (cause.kind) {
    case 'setup':
      text = 'First render: Angular checks every component once, whatever the strategy.';
      break;
    case 'event':
      text = eagerLike
        ? `The event marked ${t} and its parents (${parents}) for refresh. When Angular refreshes a component, it also checks its ${strategy} children, even if nothing in them changed. So the whole tree was checked.${alias}`
        : `The event marked ${t} and its parents (${parents}) as dirty. OnPush components are checked only when dirty, so the other branches were skipped.`;
      break;
    case 'signal':
      text = `${t}'s template reads a signal that changed. Only ${t} is marked for refresh; its parents are only marked to be passed through, so Angular does not check them${eagerLike ? `, even ${strategy} ones` : ''}.`;
      if (eagerLike && kids.length) {
        text += ` Refreshing ${t} checks its subtree, so its ${strategy} children (${kids.join(', ')}) were checked too.`;
      }
      break;
    case 'field':
      text = `Angular was not told about this change. With no zone.js, nothing starts a tick, so ${t} now shows an old value (see "stale"). It updates the next time ${t} is checked.`;
      break;
    case 'markForCheck':
      text = eagerLike
        ? `markForCheck() marked ${t} and its parents (${parents}) for refresh, like an event does. Refreshing a component also checks its ${strategy} children, so the whole tree was checked.${alias}`
        : `markForCheck() marked ${t} and its parents (${parents}) as dirty. Only those dirty OnPush components were checked.`;
      break;
    default:
      text = 'A tick started by something else.';
  }
  if (!ticked && cause.kind !== 'field') text += ' No tick ran.';
  if (fixed.length) text += ` ${fixed.join(', ')} was checked, so its stale value is now up to date.`;
  return text;
}
