import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ACTIONS, ACTION_IDS, STRATEGIES } from './catalog';
import { LabState } from './lab-state';
import { Tip } from './tip';

/**
 * One row of controls. Uses normal (click) bindings: the toolbar is a sibling of the
 * measured tree, so marking it dirty never makes Angular check the tree.
 */
@Component({
  selector: 'cd-toolbar',
  imports: [RouterLink, RouterLinkActive, Tip],
  template: `
    <div class="toolbar">
      <div class="tb-group">
        <span class="tb-label">
          View
          <cd-tip><b>Tree</b> shows each result at once. <b>Flow</b> replays the pass step by step, in the order Angular checks components.</cd-tip>
        </span>
        <nav class="segmented" aria-label="View">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Tree</a>
          <a routerLink="/flow" routerLinkActive="active" ariaCurrentWhenActive="page">Flow</a>
        </nav>
      </div>

      <div class="tb-group">
        <span class="tb-label">
          Strategy
          <cd-tip>
            <dl>
              @for (s of strategies; track s.id) {
                <dt>{{ s.id }}</dt>
                <dd>{{ s.help }}</dd>
              }
            </dl>
          </cd-tip>
        </span>
        <div class="segmented" role="group" aria-label="Strategy">
          @for (s of strategies; track s.id) {
            <button
              type="button"
              [class.active]="state.strategy() === s.id"
              [attr.aria-pressed]="state.strategy() === s.id"
              [disabled]="locked()"
              (click)="state.setStrategy(s.id)"
            >
              {{ s.id }}
            </button>
          }
        </div>
      </div>

      <div class="tb-group">
        <span class="tb-label">
          Action
          <cd-tip>
            <dl>
              @for (a of actionIds; track a) {
                <dt>{{ actions[a].label }}</dt>
                <dd>{{ actions[a].help }}</dd>
              }
            </dl>
          </cd-tip>
        </span>
        <div class="segmented" role="group" aria-label="Action">
          @for (a of actionIds; track a) {
            <button
              type="button"
              [class.active]="state.action() === a"
              [attr.aria-pressed]="state.action() === a"
              [disabled]="locked()"
              (click)="state.action.set(a)"
            >
              {{ actions[a].label }}
            </button>
          }
        </div>
      </div>

      <button type="button" class="ghost tb-reset" [disabled]="locked()" (click)="state.resetValues()">
        Reset values
      </button>
    </div>
  `,
})
export class Toolbar {
  protected readonly state = inject(LabState);
  protected readonly strategies = STRATEGIES;
  protected readonly actions = ACTIONS;
  protected readonly actionIds = ACTION_IDS;
  /** In a lesson, the lesson picks the strategy and the action. */
  protected readonly locked = computed(() => this.state.panel() === 'lessons');
}
