import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { CdTracker, NodeHandle, TickResult, clearStatus, setText } from './cd-tracker';
import { EDGES, FLOW_H, FLOW_W, STEP_MS, boxStyle } from './flow-layout';
import { FLOW_NODES } from './flow-node';
import { LabState } from './lab-state';
import { NativeClick } from './native-click';
import { Rebuild } from './rebuild';
import { STATUS_LABEL, TREE, WALK_ORDER, walkStatuses } from './tree-data';
import { TREE_NODES } from './tree-node';

/** The "App" box: the stage itself, the direct parent of the measured tree. */
const APP_INNER = `
    <span class="probe">{{ trackApp() }}</span>
    <span class="card-head">
      <strong class="name">App</strong>
      <span class="badge badge-OnPush">OnPush</span>
    </span>
    <span class="vals">parent of the tree</span>
    <span class="card-foot"><span class="status"></span></span>
`;

/**
 * Shared stage logic.
 *
 * IMPORTANT: the stage is OnPush and reads only `strategy` and `generation`. Everything else
 * on the page (toolbar, side panel, lessons) is a SIBLING of the stage, never an ancestor of
 * the tree. So when they update, Angular skips the stage and the measurement stays clean.
 */
@Directive()
abstract class StageBase implements OnDestroy {
  protected readonly state = inject(LabState);
  protected readonly tracker = inject(CdTracker);
  protected readonly tree = TREE;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** A new strategy or generation rebuilds the whole tree (see Rebuild). */
  protected readonly key = computed(() => `${this.state.strategy()}-${this.state.generation()}`);

  private readonly handle: NodeHandle = {
    name: 'App',
    card: () => this.host.querySelector('.app-card'),
    field: () => 0,
    run: () => {},
  };

  constructor() {
    this.tracker.register(this.handle);
  }

  ngOnDestroy(): void {
    this.tracker.unregister(this.handle);
  }

  protected trackApp(): string {
    this.tracker.recordCheck('App');
    return '';
  }
}

/** Tree view: cards in a classic tree. The result is painted at once. */
@Component({
  selector: 'cd-tree-stage',
  imports: [NgComponentOutlet, Rebuild],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tree-scroll">
      <div class="tree-inner">
        <div class="card app-card">${APP_INNER}</div>
        <div class="tree">
          <ng-container *cdRebuild="key()">
            <ng-container *ngComponentOutlet="component(); inputs: { node: tree }" />
          </ng-container>
        </div>
      </div>
    </div>
  `,
})
export class TreeStage extends StageBase {
  protected readonly component = computed(() => TREE_NODES[this.state.strategy()]);

  constructor() {
    super();
    this.tracker.paintStatuses = true;
  }
}

/** Flow view: a node graph. Each pass is replayed step by step along the edges. */
@Component({
  selector: 'cd-flow-stage',
  imports: [NgComponentOutlet, NativeClick, Rebuild],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flow-bar">
      <span class="walk-caption" #caption aria-live="polite">—</span>
      <!-- Plain DOM click: this button is inside the stage, so a (click) would mark it dirty. -->
      <button type="button" class="ghost" [nativeClick]="replay">↻ Replay</button>
    </div>
    <div class="canvas-wrap">
      <div class="canvas" #canvas>
        <ng-container *cdRebuild="key()">
          <svg class="edges" [attr.viewBox]="viewBox" preserveAspectRatio="none" aria-hidden="true">
            @for (e of edges; track e.to) {
              <path class="edge" [attr.data-to]="e.to" [attr.d]="e.d" />
            }
          </svg>
        </ng-container>
        <!--
          Keep the outlet in its own block. Right after an <svg> in the same block, Angular
          creates the dynamic component's host element in the SVG namespace, and it won't render.
        -->
        <ng-container *cdRebuild="key()">
          <ng-container *ngComponentOutlet="component(); inputs: { node: tree }" />
        </ng-container>
        <div class="card fnode app-card" data-name="App" [style.left.%]="appBox.left" [style.top.%]="appBox.top">
          <span class="port port-out"></span>
          ${APP_INNER}
        </div>
      </div>
    </div>
  `,
})
export class FlowStage extends StageBase {
  protected readonly component = computed(() => FLOW_NODES[this.state.strategy()]);
  protected readonly edges = EDGES;
  protected readonly viewBox = `0 0 ${FLOW_W} ${FLOW_H}`;
  protected readonly appBox = boxStyle('App');

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly caption = viewChild.required<ElementRef<HTMLElement>>('caption');
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private last: TickResult | null = null;
  private readonly unsubscribe: () => void;

  constructor() {
    super();
    this.tracker.paintStatuses = false;
    this.unsubscribe = this.tracker.onResult((r) => this.walk(r));
  }

  override ngOnDestroy(): void {
    super.ngOnDestroy();
    this.unsubscribe();
    this.stop();
  }

  protected readonly replay = () => {
    if (this.last) this.walk(this.last);
  };

  /** Replay one pass. Direct DOM only, so the animation never triggers change detection. */
  private walk(r: TickResult | null): void {
    this.stop();
    const canvas = this.canvas().nativeElement;
    const caption = this.caption().nativeElement;
    const box = (n: string) => canvas.querySelector<HTMLElement>(`.fnode[data-name="${n}"]`);
    const edge = (n: string) => canvas.querySelector<SVGPathElement>(`.edge[data-to="${n}"]`);

    for (const n of WALK_ORDER) {
      const b = box(n);
      if (b) {
        clearStatus(b);
        setText(b, '.status', '');
      }
      edge(n)?.classList.remove('e-checked', 'e-passed', 'e-skipped', 'e-unreached');
    }

    if (!r) {
      caption.textContent = 'Make your guess, then press Run.';
      return;
    }
    this.last = r;
    if (!r.ticked) {
      WALK_ORDER.forEach((n) => box(n)?.classList.add('st-idle'));
      caption.textContent = 'No tick ran. Angular was not notified, so nothing walked the tree.';
      return;
    }

    const statuses = walkStatuses(r.checked);
    const steps = WALK_ORDER.filter((n) => statuses.get(n) !== 'unreached');
    for (const n of WALK_ORDER.filter((n) => statuses.get(n) === 'unreached')) {
      box(n)?.classList.add('st-unreached');
      edge(n)?.classList.add('e-unreached');
      if (box(n)) setText(box(n)!, '.status', STATUS_LABEL.unreached);
    }

    const delay = this.reducedMotion ? 0 : STEP_MS;
    steps.forEach((n, i) => {
      this.timers.push(
        setTimeout(() => {
          canvas.querySelector('.is-cursor')?.classList.remove('is-cursor');
          const status = statuses.get(n)!;
          const b = box(n);
          if (b) {
            b.classList.add(`st-${status}`, 'is-cursor');
            setText(b, '.status', STATUS_LABEL[status]);
          }
          edge(n)?.classList.add(`e-${status}`);
          caption.textContent = `Step ${i + 1} of ${steps.length} · ${n}: ${STATUS_LABEL[status]}`;
        }, i * delay),
      );
    });
    this.timers.push(
      setTimeout(() => {
        canvas.querySelector('.is-cursor')?.classList.remove('is-cursor');
        caption.textContent = `${r.title} · ${r.checkedCount} of 7 checked`;
      }, steps.length * delay),
    );
  }

  private stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
