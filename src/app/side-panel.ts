import { Component, computed, inject } from '@angular/core';
import { ACTIONS } from './catalog';
import { CdTracker } from './cd-tracker';
import { LabState } from './lab-state';
import { NativeClick } from './native-click';
import { TREE_ORDER } from './tree-data';

/**
 * Explore results and the lessons. Plain Angular templates and signals: this panel is a
 * sibling of the measured tree, so refreshing it never makes Angular check the tree.
 */
@Component({
  selector: 'cd-side-panel',
  imports: [NativeClick],
  template: `
    <div class="side">
      <div class="tabs" role="tablist" aria-label="Mode">
        <button role="tab" type="button" [attr.aria-selected]="state.panel() === 'explore'" (click)="state.setPanel('explore')">
          Explore
        </button>
        <button role="tab" type="button" [attr.aria-selected]="state.panel() === 'lessons'" (click)="state.setPanel('lessons')">
          Lessons <span class="tab-count">{{ state.lessons.length }}</span>
        </button>
      </div>

      @if (state.panel() === 'explore') {
        <div class="tab-body" role="tabpanel">
          <p class="howto">Click any component to run <b>{{ actionLabel() }}</b> inside it:</p>
          <code class="code">{{ actionCode() }}</code>

          @if (tracker.lastResult(); as r) {
            <div class="result" aria-live="polite">
              <div class="result-kicker">{{ r.ticked ? 'Tick #' + r.id : 'No tick' }}</div>
              <div class="result-title">{{ r.title }}</div>
              <div class="result-meter"><b>{{ r.checkedCount }}</b> of 7 components checked</div>
              <div class="chips">
                @for (n of chipOrder; track n) {
                  <span class="chip" [class.chip-on]="r.checked.has(n)" [class.chip-target]="n === r.target">{{ n }}</span>
                }
              </div>
              <p class="result-why">{{ r.explanation }}</p>
            </div>
          }

          <h3 class="h-title">History</h3>
          <ol class="history">
            @for (h of tracker.history(); track h.key) {
              <li class="h-row" [class.h-none]="!h.ticked">
                <span class="h-id">{{ h.ticked ? '#' + h.id : '—' }}</span>
                <span class="h-cause">{{ h.title }}</span>
                <span class="dots">
                  @for (n of treeOrder; track n) {
                    <span class="dot" [class.dot-on]="h.checked.has(n)" [title]="n"></span>
                  }
                  <span class="dots-count">{{ h.checkedCount }}/7</span>
                </span>
              </li>
            }
          </ol>
        </div>
      } @else {
        <div class="tab-body lesson" role="tabpanel">
          <div class="lesson-nav">
            <span class="lesson-count">Lesson {{ state.lessonIndex() + 1 }} of {{ state.lessons.length }}</span>
            <div class="lesson-dots">
              @for (l of state.lessons; track l.title; let j = $index) {
                <button
                  type="button"
                  class="ldot"
                  [class.ldot-on]="j === state.lessonIndex()"
                  [class.ldot-done]="state.completed().includes(j)"
                  [attr.aria-label]="'Lesson ' + (j + 1) + ': ' + l.title"
                  [attr.aria-current]="j === state.lessonIndex() ? 'step' : null"
                  (click)="state.startLesson(j)"
                ></button>
              }
            </div>
          </div>

          <h3 class="lesson-title">{{ state.lesson().title }}</h3>
          <div class="lesson-setup">
            <span class="pill">{{ state.lesson().strategy }}</span>
            <span class="pill">{{ lessonAction() }}</span>
            <span class="pill pill-target">⚡ in {{ state.lesson().target }}</span>
          </div>
          <p class="lesson-q">{{ state.lesson().question }}</p>

          @switch (state.phase()) {
            @case ('predict') {
              <p class="howto">
                <b>Your guess:</b> click the components you think Angular will check (in the tree, or here).
              </p>
              <div class="chips">
                @for (n of treeOrder; track n) {
                  <button
                    type="button"
                    class="chip chip-btn"
                    [class.chip-guess]="state.predictions().includes(n)"
                    [attr.aria-pressed]="state.predictions().includes(n)"
                    (click)="state.togglePrediction(n)"
                  >
                    {{ n }}
                  </button>
                }
              </div>
              <!-- Plain DOM click, so pressing Run adds nothing to the measured tick. -->
              <button type="button" class="primary run" [nativeClick]="run">
                {{ state.predictions().length ? 'Run ▶' : 'Run ▶ (my guess: none)' }}
              </button>
            }
            @case ('running') {
              <p class="howto running">Running… watch the tree.</p>
            }
            @case ('revealed') {
              @if (state.outcome(); as o) {
                <div class="score" [class.score-perfect]="o.correct === o.total">
                  <b>{{ o.correct }}/{{ o.total }}</b> {{ o.correct === o.total ? 'Perfect!' : 'right' }}
                </div>
                <p class="answer">Checked: <b>{{ o.actual.length ? o.actual.join(', ') : 'none' }}</b></p>
                @if (o.missed.length) {
                  <p class="miss">You missed: {{ o.missed.join(', ') }}</p>
                }
                @if (o.extra.length) {
                  <p class="miss">Not checked: {{ o.extra.join(', ') }}</p>
                }
                <div class="takeaway"><b>Takeaway.</b> {{ state.lesson().takeaway }}</div>
                <div class="lesson-actions">
                  <button type="button" class="ghost" (click)="state.startLesson(state.lessonIndex())">Try again</button>
                  @if (state.lessonIndex() < state.lessons.length - 1) {
                    <button type="button" class="primary" (click)="state.startLesson(state.lessonIndex() + 1)">Next lesson →</button>
                  } @else {
                    <button type="button" class="primary" (click)="state.setPanel('explore')">Done → Explore</button>
                  }
                </div>
              }
            }
          }
        </div>
      }
    </div>
  `,
})
export class SidePanel {
  protected readonly state = inject(LabState);
  protected readonly tracker = inject(CdTracker);
  protected readonly treeOrder = TREE_ORDER;
  protected readonly chipOrder = ['App', ...TREE_ORDER];
  protected readonly actionLabel = computed(() => ACTIONS[this.state.action()].label);
  protected readonly actionCode = computed(() => ACTIONS[this.state.action()].code);
  protected readonly lessonAction = computed(() => ACTIONS[this.state.lesson().action].label);
  protected readonly run = () => this.state.runLesson();
}
