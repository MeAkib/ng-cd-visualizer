import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Directive,
  ElementRef,
  OnDestroy,
  OnInit,
  Type,
  inject,
  input,
  signal,
} from '@angular/core';
import { ActionId, StrategyLabel } from './catalog';
import { CdTracker, NodeHandle } from './cd-tracker';
import { NativeClick } from './native-click';
import { TreeNodeData } from './tree-data';

/**
 * The inside of a node card. Shared by the Tree view and the Flow view.
 * - `trackCheck()` is the probe: Angular evaluates it only when it checks this template.
 * - `(cdevent)` is a normal template event listener, used by the "Event" action.
 * - `.status`, `.stale` and `.guess` are filled in by the tracker with direct DOM writes.
 */
export const CARD_INNER = `
    <span class="probe" (cdevent)="onEvent()">{{ trackCheck() }}</span>
    <span class="guess" hidden></span>
    <span class="card-head">
      <strong class="name">{{ node().name }}</strong>
      <span class="badge badge-{{ strategy }}">{{ strategy }}</span>
    </span>
    <span class="vals">signal <b>{{ count() }}</b> · field <b class="field-value">{{ field }}</b></span>
    <span class="card-foot">
      <span class="status"></span>
      <span class="stale" hidden>⚠ real <b class="stale-real"></b></span>
    </span>
`;

const TREE_TEMPLATE = `
  <button type="button" class="card" [nativeClick]="onCardClick" aria-label="Component {{ node().name }}">
    ${CARD_INNER}
  </button>

  @if (node().children.length) {
    <div class="children">
      @for (child of node().children; track child.name) {
        <!-- Children use the same component class (same strategy) as this node. -->
        <ng-container *ngComponentOutlet="childType; inputs: { node: child }" />
      }
    </div>
  }
`;

/** Shared logic. The node classes differ ONLY in `changeDetection` (and Tree vs Flow layout). */
@Directive()
export abstract class TreeNodeBase implements OnInit, OnDestroy {
  abstract readonly strategy: string;

  readonly node = input.required<TreeNodeData>();

  /** Reactive state: Angular knows when it changes. */
  protected readonly count = signal(0);
  /** Plain state: Angular has no idea when it changes. */
  protected field = 0;

  protected readonly childType = this.constructor as Type<TreeNodeBase>;

  private readonly tracker = inject(CdTracker);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private handle!: NodeHandle;

  ngOnInit(): void {
    this.handle = {
      name: this.node().name,
      card: () => this.host.querySelector(':scope > .card'),
      field: () => this.field,
      run: (action) => this.run(action),
    };
    this.tracker.register(this.handle);
  }

  ngOnDestroy(): void {
    this.tracker.unregister(this.handle);
  }

  /** Runs during change detection of THIS component. Must not change Angular state. */
  protected trackCheck(): string {
    this.tracker.recordCheck(this.node().name);
    return '';
  }

  /** Empty on purpose: a template listener firing is enough to mark this view dirty. */
  protected onEvent(): void {}

  /** Plain DOM click (see NativeClick): what happens depends on Explore vs Lessons. */
  protected readonly onCardClick = () => this.tracker.cardClicked(this.node().name);

  private run(action: ActionId): void {
    switch (action) {
      case 'event':
        this.host.querySelector(':scope > .card .probe')!.dispatchEvent(new CustomEvent('cdevent'));
        break;
      case 'signal':
        this.count.update((v) => v + 1);
        break;
      case 'field':
        this.field++;
        break;
      case 'markForCheck':
        this.cdr.markForCheck();
        break;
    }
  }
}

@Component({
  selector: 'cd-node-eager',
  template: TREE_TEMPLATE,
  imports: [NgComponentOutlet, NativeClick],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class EagerNode extends TreeNodeBase {
  readonly strategy = 'Eager';
}

@Component({
  selector: 'cd-node-onpush',
  template: TREE_TEMPLATE,
  imports: [NgComponentOutlet, NativeClick],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnPushNode extends TreeNodeBase {
  readonly strategy = 'OnPush';
}

@Component({
  selector: 'cd-node-default',
  template: TREE_TEMPLATE,
  imports: [NgComponentOutlet, NativeClick],
  // Deprecated in v22: same enum value (1) as Eager.
  changeDetection: ChangeDetectionStrategy.Default,
})
export class DefaultNode extends TreeNodeBase {
  readonly strategy = 'Default';
}

export const TREE_NODES: Record<StrategyLabel, Type<unknown>> = {
  Eager: EagerNode,
  OnPush: OnPushNode,
  Default: DefaultNode,
};
