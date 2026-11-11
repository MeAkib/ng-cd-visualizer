import { Component, OnInit, inject, input } from '@angular/core';
import { ViewId } from './catalog';
import { LabState } from './lab-state';
import { SidePanel } from './side-panel';
import { FlowStage, TreeStage } from './stage';
import { Toolbar } from './toolbar';

/** The lab. `/` shows the Tree view, `/flow` the Flow view (set by route data). */
@Component({
  selector: 'cd-lab-page',
  imports: [Toolbar, TreeStage, FlowStage, SidePanel],
  template: `
    <cd-toolbar />
    <div class="lab" [class.lab-lessons]="state.panel() === 'lessons'">
      <section class="stage-panel" aria-label="Component tree">
        @if (view() === 'flow') {
          <cd-flow-stage />
        } @else {
          <cd-tree-stage />
        }
        <div class="legend" aria-hidden="true">
          <span class="lg lg-checked">✓ checked</span>
          <span class="lg lg-passed">↓ passed through</span>
          <span class="lg lg-skipped">skipped</span>
          <span class="lg lg-unreached">not reached</span>
          <span class="lg lg-target">⚡ action runs here</span>
          <span class="lg lg-stale">⚠ stale value</span>
        </div>
      </section>
      <cd-side-panel />
    </div>
  `,
})
export class LabPage implements OnInit {
  readonly view = input<ViewId>('tree');
  protected readonly state = inject(LabState);

  ngOnInit(): void {
    this.state.pageInit(this.view());
  }
}
