import { Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LabState, Panel } from './lab-state';

const SEEN_KEY = 'cd-lab-intro-seen';

/** App shell: header, the routed lab page, and the first-visit intro. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <header class="shell">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">CD</span>
        <span>
          <strong>Change Detection Lab</strong>
          <small>Angular v22 · zoneless · real components, real measurements</small>
        </span>
      </div>
      <div class="shell-actions">
        <button type="button" class="ghost" (click)="openIntro()">What is this?</button>
        <!-- A plain link (no Angular binding), so clicking it never starts change detection. -->
        <a
          class="gh-link"
          href="https://github.com/MeAkib/ng-cd-visualizer"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Source code on GitHub (opens in a new tab)"
        >
          <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" fill="currentColor">
            <path
              d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
            />
          </svg>
          <span>GitHub</span>
        </a>
      </div>
    </header>

    <router-outlet />

    <dialog class="intro" #intro aria-labelledby="intro-title" (close)="markSeen()">
      <h2 id="intro-title">See how Angular change detection works</h2>
      <p>
        Angular updates the screen by <b>checking</b> component templates. This lab shows
        <b>which components Angular checks</b> after something happens, and which ones it skips.
      </p>
      <ul>
        <li>Every box is a <b>real Angular component</b>. Nothing is simulated.</li>
        <li>It uses <b>Angular v22</b>: no zone.js, and <b>OnPush</b> is the default.</li>
        <li><b>Tree</b> shows results at once. <b>Flow</b> replays each step.</li>
      </ul>
      <div class="intro-actions">
        <button type="button" class="primary" (click)="start('lessons')">Start the lessons (5 min)</button>
        <button type="button" class="ghost" (click)="start('explore')">Explore on my own</button>
      </div>
    </dialog>
  `,
})
export class App {
  private readonly state = inject(LabState);
  private readonly intro = viewChild.required<ElementRef<HTMLDialogElement>>('intro');

  constructor() {
    afterNextRender(() => {
      if (!read(SEEN_KEY)) this.openIntro();
    });
  }

  protected openIntro(): void {
    this.intro().nativeElement.showModal();
  }

  protected start(panel: Panel): void {
    this.state.setPanel(panel);
    this.intro().nativeElement.close();
  }

  protected markSeen(): void {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Storage can be blocked (private mode). The intro will just show again next time.
    }
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
