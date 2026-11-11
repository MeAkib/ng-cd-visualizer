import { Component } from '@angular/core';

let nextId = 0;

/** A small ⓘ hint. Shows on hover and on keyboard focus (pure CSS). */
@Component({
  selector: 'cd-tip',
  host: { class: 'tip' },
  template: `
    <button type="button" class="tip-btn" [attr.aria-describedby]="id" aria-label="More info">ⓘ</button>
    <span class="tip-body" role="tooltip" [id]="id"><ng-content /></span>
  `,
})
export class Tip {
  protected readonly id = `tip-${nextId++}`;
}
